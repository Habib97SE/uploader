import { io } from "next/cache"

import { requireSession } from "@/features/auth/server/dal"
import type { UploadedFile } from "@/features/upload/lib/types"
import { parseStoredTakenAt } from "@/features/upload/server/taken-at"

type B2Auth = {
  authorizationToken: string
  apiUrl: string
  downloadUrl: string
  bucketId: string
  bucketName: string
}

type B2UploadTarget = {
  uploadUrl: string
  authorizationToken: string
}

type CachedAuth = {
  auth: B2Auth
  expiresAt: number
}

const AUTH_TTL_MS = 1000 * 60 * 60 * 12

let cachedAuth: CachedAuth | null = null

function requireEnv(name: string) {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`)
  }
  return value
}

export function encodeB2FileName(fileName: string) {
  return encodeURIComponent(fileName).replace(/%2F/g, "/")
}

export function sanitizeFileName(fileName: string) {
  const baseName = fileName.split(/[/\\]/).pop()?.trim() || "file"
  return baseName.replace(/[\u0000-\u001F]/g, "")
}

export function buildObjectKey(fileName: string) {
  const now = new Date()
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, "0")
  const day = String(now.getUTCDate()).padStart(2, "0")
  return `${year}-${month}-${day}/${Date.now()}-${sanitizeFileName(fileName)}`
}

export async function getB2Auth(): Promise<B2Auth> {
  return authorizeAccount()
}

export function clearB2AuthCache() {
  cachedAuth = null
}

async function authorizeAccount(): Promise<B2Auth> {
  await io()

  if (cachedAuth && Date.now() < cachedAuth.expiresAt) {
    return cachedAuth.auth
  }

  const keyId = requireEnv("BLACKBLAZE_BUCKET_KEY_ID")
  const applicationKey = requireEnv("BLACKBLAZE_BUCKET_APPLICATION_KEY")
  const credentials = Buffer.from(`${keyId}:${applicationKey}`).toString("base64")

  const authorizeUrl =
    process.env.BLACKBLAZE_AUTHORIZE_URL?.trim() ||
    "https://api.backblazeb2.com/b2api/v3/b2_authorize_account"

  const response = await fetch(
    authorizeUrl,
    {
      headers: { Authorization: `Basic ${credentials}` },
      cache: "no-store",
    }
  )

  const data = (await response.json()) as {
    authorizationToken?: string
    message?: string
    apiInfo?: {
      storageApi?: {
        apiUrl?: string
        downloadUrl?: string
        bucketId?: string | null
        bucketName?: string | null
      }
    }
  }

  const storage = data.apiInfo?.storageApi
  if (!response.ok || !data.authorizationToken || !storage?.apiUrl) {
    throw new Error(data.message || "Could not authorize with Backblaze B2")
  }

  const bucketId = storage.bucketId || process.env.BLACKBLAZE_BUCKET_ID
  const bucketName =
    storage.bucketName || process.env.BLACKBLAZE_BUCKET_NAME || "Backblaze B2"

  if (!bucketId) {
    throw new Error("Backblaze bucket ID is missing")
  }

  const auth: B2Auth = {
    authorizationToken: data.authorizationToken,
    apiUrl: storage.apiUrl,
    downloadUrl: storage.downloadUrl || "",
    bucketId,
    bucketName,
  }

  cachedAuth = {
    auth,
    expiresAt: Date.now() + AUTH_TTL_MS,
  }

  return auth
}

async function getUploadTarget(auth: B2Auth): Promise<B2UploadTarget> {
  const response = await fetch(`${auth.apiUrl}/b2api/v3/b2_get_upload_url`, {
    method: "POST",
    headers: {
      Authorization: auth.authorizationToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ bucketId: auth.bucketId }),
    cache: "no-store",
  })

  const data = (await response.json()) as {
    uploadUrl?: string
    authorizationToken?: string
    message?: string
  }

  if (!response.ok || !data.uploadUrl || !data.authorizationToken) {
    if (response.status === 401) {
      cachedAuth = null
    }
    throw new Error(data.message || "Could not get a Backblaze upload URL")
  }

  return {
    uploadUrl: data.uploadUrl,
    authorizationToken: data.authorizationToken,
  }
}

async function postFile(options: {
  auth: B2Auth
  objectKey: string
  contentType: string
  body: Buffer
  takenAt: number
}) {
  const target = await getUploadTarget(options.auth)
  return fetch(target.uploadUrl, {
    method: "POST",
    headers: {
      Authorization: target.authorizationToken,
      "X-Bz-File-Name": encodeB2FileName(options.objectKey),
      "Content-Type": options.contentType,
      "Content-Length": String(options.body.byteLength),
      "X-Bz-Content-Sha1": "do_not_verify",
      "X-Bz-Info-taken-at": encodeURIComponent(String(options.takenAt)),
    },
    body: new Uint8Array(options.body),
    cache: "no-store",
  })
}

export async function uploadToB2(options: {
  fileName: string
  contentType: string
  body: Buffer
  takenAt: number
}): Promise<UploadedFile> {
  const objectKey = buildObjectKey(options.fileName)
  const contentType = options.contentType || "b2/x-auto"

  let auth = await authorizeAccount()
  let response = await postFile({
    auth,
    objectKey,
    contentType,
    body: options.body,
    takenAt: options.takenAt,
  })

  if (response.status === 401) {
    cachedAuth = null
    auth = await authorizeAccount()
    response = await postFile({
      auth,
      objectKey,
      contentType,
      body: options.body,
      takenAt: options.takenAt,
    })
  }

  const data = (await response.json()) as {
    fileId?: string
    fileName?: string
    contentType?: string
    contentLength?: number
    uploadTimestamp?: number
    message?: string
  }

  if (!response.ok || !data.fileId || !data.fileName) {
    throw new Error(data.message || "Backblaze upload failed")
  }

  return {
    fileId: data.fileId,
    fileName: data.fileName,
    contentType: data.contentType || contentType,
    contentLength: data.contentLength ?? 0,
    uploadedAt: data.uploadTimestamp ?? Date.now(),
  }
}

export type StoredFile = {
  fileId: string
  fileName: string
  contentType: string
  contentLength: number
  uploadedAt: number
  takenAt: number
}

type B2ListedFile = {
  fileId?: string
  fileName?: string
  contentType?: string
  contentLength?: number
  uploadTimestamp?: number
  action?: string
  fileInfo?: Record<string, string>
}

async function listFileNamesPage(
  auth: B2Auth,
  startFileName?: string
) {
  const response = await fetch(`${auth.apiUrl}/b2api/v3/b2_list_file_names`, {
    method: "POST",
    headers: {
      Authorization: auth.authorizationToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      bucketId: auth.bucketId,
      maxFileCount: 1000,
      ...(startFileName ? { startFileName } : {}),
    }),
    cache: "no-store",
  })

  const data = (await response.json()) as {
    files?: B2ListedFile[]
    nextFileName?: string | null
    message?: string
  }

  return { response, data }
}

export async function listB2Files(): Promise<StoredFile[]> {
  await requireSession()
  let auth = await authorizeAccount()
  let startFileName: string | undefined
  const files: StoredFile[] = []

  while (true) {
    let { response, data } = await listFileNamesPage(auth, startFileName)

    if (response.status === 401) {
      cachedAuth = null
      auth = await authorizeAccount()
      ;({ response, data } = await listFileNamesPage(auth, startFileName))
    }

    if (!response.ok || !Array.isArray(data.files)) {
      throw new Error(data.message || "Could not list files in Backblaze B2")
    }

    for (const file of data.files) {
      if (
        file.action !== "upload" ||
        !file.fileId ||
        !file.fileName ||
        file.fileName.endsWith("/")
      ) {
        continue
      }

      const uploadedAt = file.uploadTimestamp ?? 0
      const takenAt = parseStoredTakenAt(file.fileInfo?.["taken-at"])

      files.push({
        fileId: file.fileId,
        fileName: file.fileName,
        contentType: file.contentType || "b2/x-auto",
        contentLength: file.contentLength ?? 0,
        uploadedAt,
        takenAt,
      })
    }

    if (!data.nextFileName) break
    startFileName = data.nextFileName
  }

  return files.sort(
    (left, right) =>
      (right.takenAt || right.uploadedAt) - (left.takenAt || left.uploadedAt)
  )
}

export function isSafeObjectKey(fileName: string) {
  return (
    fileName.length > 0 &&
    fileName.length <= 1024 &&
    !fileName.startsWith("/") &&
    !fileName.includes("..") &&
    !fileName.includes("\\")
  )
}

async function fetchB2File(auth: B2Auth, fileName: string) {
  const url = `${auth.downloadUrl}/file/${encodeURIComponent(auth.bucketName)}/${encodeB2FileName(fileName)}`
  return fetch(url, {
    headers: { Authorization: auth.authorizationToken },
    cache: "no-store",
  })
}

export async function downloadB2File(fileName: string) {
  await requireSession()
  if (!isSafeObjectKey(fileName)) {
    throw new Error("Invalid file name")
  }

  let auth = await authorizeAccount()
  let response = await fetchB2File(auth, fileName)

  if (response.status === 401) {
    cachedAuth = null
    auth = await authorizeAccount()
    response = await fetchB2File(auth, fileName)
  }

  return response
}
