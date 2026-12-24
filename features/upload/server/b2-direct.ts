import "server-only"

import type { UploadedFile } from "@/features/upload/lib/types"
import {
  clearB2AuthCache,
  encodeB2FileName,
  getB2Auth,
} from "@/features/upload/server/b2"

export const SIMPLE_UPLOAD_MAX_BYTES = 100 * 1024 * 1024
export const LARGE_UPLOAD_PART_BYTES = 10 * 1024 * 1024
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 * 1024

type B2Auth = Awaited<ReturnType<typeof getB2Auth>>

async function b2Json<T>(
  auth: B2Auth,
  path: string,
  body: Record<string, unknown>
) {
  const send = (current: B2Auth) =>
    fetch(`${current.apiUrl}/b2api/v3/${path}`, {
      method: "POST",
      headers: {
        Authorization: current.authorizationToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    })

  let current = auth
  let response = await send(current)
  if (response.status === 401) {
    clearB2AuthCache()
    current = await getB2Auth()
    response = await send(current)
  }

  const data = (await response.json()) as T & { message?: string }
  return { response, data }
}

export async function createDirectUploadTarget() {
  const auth = await getB2Auth()
  const { response, data } = await b2Json<{
    uploadUrl?: string
    authorizationToken?: string
  }>(auth, "b2_get_upload_url", { bucketId: auth.bucketId })

  if (!response.ok || !data.uploadUrl || !data.authorizationToken) {
    throw new Error(data.message || "Could not get a Backblaze upload URL")
  }

  return {
    uploadUrl: data.uploadUrl,
    authorizationToken: data.authorizationToken,
  }
}

export async function startDirectLargeFile(options: {
  objectKey: string
  contentType: string
  takenAt: number
}) {
  const auth = await getB2Auth()
  const { response, data } = await b2Json<{
    fileId?: string
    fileName?: string
  }>(auth, "b2_start_large_file", {
    bucketId: auth.bucketId,
    fileName: options.objectKey,
    contentType: options.contentType,
    fileInfo: {
      "taken-at": String(options.takenAt),
    },
  })

  if (!response.ok || !data.fileId || !data.fileName) {
    throw new Error(data.message || "Could not start a large Backblaze upload")
  }

  return {
    fileId: data.fileId,
    fileName: data.fileName,
  }
}

export async function getDirectUploadPartTarget(fileId: string) {
  const auth = await getB2Auth()
  const { response, data } = await b2Json<{
    uploadUrl?: string
    authorizationToken?: string
  }>(auth, "b2_get_upload_part_url", { fileId })

  if (!response.ok || !data.uploadUrl || !data.authorizationToken) {
    throw new Error(data.message || "Could not get a Backblaze part upload URL")
  }

  return {
    uploadUrl: data.uploadUrl,
    authorizationToken: data.authorizationToken,
  }
}

export async function finishDirectLargeFile(
  fileId: string,
  partSha1Array: string[]
): Promise<UploadedFile> {
  const auth = await getB2Auth()
  const { response, data } = await b2Json<{
    fileId?: string
    fileName?: string
    contentType?: string
    contentLength?: number
    uploadTimestamp?: number
  }>(auth, "b2_finish_large_file", { fileId, partSha1Array })

  if (!response.ok || !data.fileId || !data.fileName) {
    throw new Error(data.message || "Could not finish the large Backblaze upload")
  }

  return {
    fileId: data.fileId,
    fileName: data.fileName,
    contentType: data.contentType || "b2/x-auto",
    contentLength: data.contentLength ?? 0,
    uploadedAt: data.uploadTimestamp ?? Date.now(),
  }
}

export async function cancelDirectLargeFile(fileId: string) {
  const auth = await getB2Auth()
  await b2Json(auth, "b2_cancel_large_file", { fileId })
}

export async function getDirectFileInfo(fileId: string) {
  const auth = await getB2Auth()
  const { response, data } = await b2Json<{
    fileId?: string
    fileName?: string
    contentType?: string
    contentLength?: number
    uploadTimestamp?: number
    action?: string
    bucketId?: string
  }>(auth, "b2_get_file_info", { fileId })

  if (response.status === 404) return null
  if (!response.ok || !data.fileId || !data.fileName) {
    throw new Error(data.message || "Could not verify the uploaded file")
  }

  return data
}

export function encodeDirectFileName(objectKey: string) {
  return encodeB2FileName(objectKey)
}
