import "server-only"

import { io } from "next/cache"

import { requireSession } from "@/features/auth/server/dal"
import { parseStoredTakenAt } from "@/lib/taken-at"

export type B2Auth = {
  authorizationToken: string
  apiUrl: string
  downloadUrl: string
  bucketId: string
  bucketName: string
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

const BACKBLAZE_AUTHORIZE_URL =
  "https://api.backblazeb2.com/b2api/v3/b2_authorize_account"

export function getAuthorizeUrl() {
  const configured = process.env.BLACKBLAZE_AUTHORIZE_URL?.trim()
  if (!configured) return BACKBLAZE_AUTHORIZE_URL

  let url: URL
  try {
    url = new URL(configured)
  } catch {
    throw new Error("BLACKBLAZE_AUTHORIZE_URL is invalid")
  }

  if (url.toString() === BACKBLAZE_AUTHORIZE_URL) {
    return BACKBLAZE_AUTHORIZE_URL
  }

  const localHost = url.hostname === "localhost" || url.hostname === "127.0.0.1"
  if (process.env.NODE_ENV !== "production" && localHost) {
    return url.toString()
  }

  throw new Error(
    "BLACKBLAZE_AUTHORIZE_URL must be the Backblaze authorize endpoint"
  )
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

  const authorizeUrl = getAuthorizeUrl()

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

export async function requestWithB2Auth(
  send: (auth: B2Auth) => Promise<Response>
) {
  let auth = await getB2Auth()
  let response = await send(auth)

  if (response.status === 401) {
    clearB2AuthCache()
    auth = await getB2Auth()
    response = await send(auth)
  }

  return response
}

export async function b2Json<T>(
  path: string,
  body:
    | Record<string, unknown>
    | ((auth: B2Auth) => Record<string, unknown>)
) {
  const response = await requestWithB2Auth((auth) =>
    fetch(`${auth.apiUrl}/b2api/v3/${path}`, {
      method: "POST",
      headers: {
        Authorization: auth.authorizationToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(typeof body === "function" ? body(auth) : body),
      cache: "no-store",
    })
  )

  const data = (await response.json()) as T & { message?: string }
  return { response, data }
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

async function listFileNamesPage(startFileName?: string) {
  const response = await requestWithB2Auth((auth) =>
    fetch(`${auth.apiUrl}/b2api/v3/b2_list_file_names`, {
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
  )

  const data = (await response.json()) as {
    files?: B2ListedFile[]
    nextFileName?: string | null
    message?: string
  }

  return { response, data }
}

export async function listB2Files(): Promise<StoredFile[]> {
  await requireSession()
  let startFileName: string | undefined
  const files: StoredFile[] = []

  while (true) {
    const { response, data } = await listFileNamesPage(startFileName)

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

export async function downloadB2Object(fileName: string) {
  if (!isSafeObjectKey(fileName)) {
    throw new Error("Invalid file name")
  }

  return requestWithB2Auth((auth) => fetchB2File(auth, fileName))
}

export async function downloadB2File(fileName: string) {
  await requireSession()
  return downloadB2Object(fileName)
}
