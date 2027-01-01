import "server-only"

import { io } from "next/cache"

import { requireSession } from "@/features/auth/server/dal"
import type {
  BucketStorage,
  LargeUploadRequest,
  LargeUploadStart,
  SimpleUploadTarget,
  StoredFile,
  UploadedFile,
  UploadedFileInfo,
  UploadedPart,
} from "@/lib/storage/types"
import { isSafeObjectKey } from "@/lib/storage/keys"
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

type B2ListedFile = {
  fileId?: string
  fileName?: string
  contentType?: string
  contentLength?: number
  uploadTimestamp?: number
  action?: string
  fileInfo?: Record<string, string>
}

const AUTH_TTL_MS = 1000 * 60 * 60 * 12
const UNKNOWN_CONTENT_TYPE = "b2/x-auto"

const BACKBLAZE_AUTHORIZE_URL =
  "https://api.backblazeb2.com/b2api/v3/b2_authorize_account"

function requireEnv(name: string) {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`)
  }
  return value
}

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

export class BackblazeB2Storage implements BucketStorage {
  private cachedAuth: CachedAuth | null = null

  getDisplayName() {
    return process.env.BLACKBLAZE_BUCKET_NAME || "Backblaze B2"
  }

  clearAuthCache() {
    this.cachedAuth = null
  }

  async listFiles(): Promise<StoredFile[]> {
    await requireSession()
    return this.listObjects()
  }

  async listObjects(): Promise<StoredFile[]> {
    let startFileName: string | undefined
    const files: StoredFile[] = []

    while (true) {
      const { response, data } = await this.listFileNamesPage(startFileName)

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
          contentType: file.contentType || UNKNOWN_CONTENT_TYPE,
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

  async downloadObject(fileName: string, range?: string | null) {
    if (!isSafeObjectKey(fileName)) {
      throw new Error("Invalid file name")
    }

    return this.requestWithAuth((auth) => this.fetchFile(auth, fileName, range))
  }

  async downloadFile(fileName: string, range?: string | null) {
    await requireSession()
    return this.downloadObject(fileName, range)
  }

  async createSimpleUploadTarget(): Promise<SimpleUploadTarget> {
    const { response, data } = await this.json<{
      uploadUrl?: string
      authorizationToken?: string
    }>("b2_get_upload_url", (auth) => ({ bucketId: auth.bucketId }))

    if (!response.ok || !data.uploadUrl || !data.authorizationToken) {
      throw new Error(data.message || "Could not get a Backblaze upload URL")
    }

    return {
      uploadUrl: data.uploadUrl,
      authorizationToken: data.authorizationToken,
    }
  }

  async startLargeUpload(
    options: LargeUploadRequest
  ): Promise<LargeUploadStart> {
    const { response, data } = await this.json<{
      fileId?: string
      fileName?: string
    }>("b2_start_large_file", (auth) => ({
      bucketId: auth.bucketId,
      fileName: options.objectKey,
      contentType: options.contentType,
      fileInfo: {
        "taken-at": String(options.takenAt),
      },
    }))

    if (!response.ok || !data.fileId || !data.fileName) {
      throw new Error(data.message || "Could not start a large Backblaze upload")
    }

    return {
      fileId: data.fileId,
      fileName: data.fileName,
    }
  }

  async getLargeUploadPartTarget(fileId: string): Promise<SimpleUploadTarget> {
    const { response, data } = await this.json<{
      uploadUrl?: string
      authorizationToken?: string
    }>("b2_get_upload_part_url", { fileId })

    if (!response.ok || !data.uploadUrl || !data.authorizationToken) {
      throw new Error(data.message || "Could not get a Backblaze part upload URL")
    }

    return {
      uploadUrl: data.uploadUrl,
      authorizationToken: data.authorizationToken,
    }
  }

  async finishLargeUpload(
    fileId: string,
    partSha1Array: string[]
  ): Promise<UploadedFile> {
    const { response, data } = await this.json<{
      fileId?: string
      fileName?: string
      contentType?: string
      contentLength?: number
      uploadTimestamp?: number
    }>("b2_finish_large_file", { fileId, partSha1Array })

    if (!response.ok || !data.fileId || !data.fileName) {
      throw new Error(
        data.message || "Could not finish the large Backblaze upload"
      )
    }

    return {
      fileId: data.fileId,
      fileName: data.fileName,
      contentType: data.contentType || UNKNOWN_CONTENT_TYPE,
      contentLength: data.contentLength ?? 0,
      uploadedAt: data.uploadTimestamp ?? Date.now(),
    }
  }

  async listLargeUploadParts(fileId: string): Promise<UploadedPart[]> {
    const parts: UploadedPart[] = []
    let startPartNumber = 1
    while (true) {
      const { response, data } = await this.json<{
        parts?: UploadedPart[]; nextPartNumber?: number | null
      }>("b2_list_parts", { fileId, startPartNumber, maxPartCount: 1000 })
      if (!response.ok || !Array.isArray(data.parts)) {
        throw new Error(data.message || "Could not read uploaded parts")
      }
      parts.push(...data.parts)
      if (!data.nextPartNumber) break
      if (data.nextPartNumber <= startPartNumber) throw new Error("Invalid part pagination")
      startPartNumber = data.nextPartNumber
    }
    return parts
  }

  async cancelLargeUpload(fileId: string) {
    const { response, data } = await this.json<{ code?: string }>("b2_cancel_large_file", { fileId })
    if (!response.ok && data.code !== "file_not_present") {
      throw new Error(data.message || "Could not cancel large upload")
    }
  }

  async deleteFile(fileName: string, fileId: string) {
    await requireSession()
    return this.deleteObject(fileName, fileId)
  }

  async deleteObject(fileName: string, fileId: string) {
    if (!isSafeObjectKey(fileName)) {
      throw new Error("Invalid file name")
    }
    if (!fileId) {
      throw new Error("Invalid file id")
    }

    const { response, data } = await this.json<{ code?: string }>("b2_delete_file_version", {
      fileName,
      fileId,
    })
    if (!response.ok && data.code !== "file_not_present") {
      throw new Error(data.message || "Could not delete the file")
    }
  }

  async getUploadedFileInfo(fileId: string): Promise<UploadedFileInfo | null> {
    const { response, data } = await this.json<UploadedFileInfo & { code?: string }>(
      "b2_get_file_info",
      { fileId }
    )

    if (response.status === 404 || data.code === "file_not_present") return null
    if (!response.ok || !data.fileId || !data.fileName) {
      throw new Error(data.message || "Could not verify the uploaded file")
    }

    return data
  }

  encodeUploadFileName(objectKey: string) {
    return encodeB2FileName(objectKey)
  }

  private async getAuth(): Promise<B2Auth> {
    await io()

    if (this.cachedAuth && Date.now() < this.cachedAuth.expiresAt) {
      return this.cachedAuth.auth
    }

    const keyId = requireEnv("BLACKBLAZE_BUCKET_KEY_ID")
    const applicationKey = requireEnv("BLACKBLAZE_BUCKET_APPLICATION_KEY")
    const credentials = Buffer.from(`${keyId}:${applicationKey}`).toString(
      "base64"
    )

    const authorizeUrl = getAuthorizeUrl()

    const response = await fetch(authorizeUrl, {
      signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Basic ${credentials}` },
      cache: "no-store",
    })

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

    const storageApi = data.apiInfo?.storageApi
    if (!response.ok || !data.authorizationToken || !storageApi?.apiUrl) {
      throw new Error(data.message || "Could not authorize with Backblaze B2")
    }

    const bucketId = storageApi.bucketId || process.env.BLACKBLAZE_BUCKET_ID
    const bucketName =
      storageApi.bucketName ||
      process.env.BLACKBLAZE_BUCKET_NAME ||
      "Backblaze B2"

    if (!bucketId) {
      throw new Error("Backblaze bucket ID is missing")
    }

    const auth: B2Auth = {
      authorizationToken: data.authorizationToken,
      apiUrl: storageApi.apiUrl,
      downloadUrl: storageApi.downloadUrl || "",
      bucketId,
      bucketName,
    }

    this.cachedAuth = {
      auth,
      expiresAt: Date.now() + AUTH_TTL_MS,
    }

    return auth
  }

  private async requestWithAuth(send: (auth: B2Auth) => Promise<Response>) {
    let auth = await this.getAuth()
    let response = await send(auth)

    if (response.status === 401) {
      this.clearAuthCache()
      auth = await this.getAuth()
      response = await send(auth)
    }

    return response
  }

  private async json<T>(
    path: string,
    body: Record<string, unknown> | ((auth: B2Auth) => Record<string, unknown>)
  ) {
    const response = await this.requestWithAuth((auth) =>
      fetch(`${auth.apiUrl}/b2api/v3/${path}`, {
        signal: AbortSignal.timeout(30_000),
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

  private async listFileNamesPage(startFileName?: string) {
    const response = await this.requestWithAuth((auth) =>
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

  private fetchFile(auth: B2Auth, fileName: string, range?: string | null) {
    const url = `${auth.downloadUrl}/file/${encodeURIComponent(auth.bucketName)}/${encodeB2FileName(fileName)}`
    return fetch(url, {
      headers: {
        Authorization: auth.authorizationToken,
        ...(range ? { Range: range } : {}),
      },
      cache: "no-store",
    })
  }
}
