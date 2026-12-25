import "server-only"

import type { UploadedFile } from "@/features/upload/lib/types"
import { b2Json, encodeB2FileName } from "@/lib/b2"

export const SIMPLE_UPLOAD_MAX_BYTES = 100 * 1024 * 1024
export const LARGE_UPLOAD_PART_BYTES = 10 * 1024 * 1024
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 * 1024

export async function createDirectUploadTarget() {
  const { response, data } = await b2Json<{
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

export async function startDirectLargeFile(options: {
  objectKey: string
  contentType: string
  takenAt: number
}) {
  const { response, data } = await b2Json<{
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

export async function getDirectUploadPartTarget(fileId: string) {
  const { response, data } = await b2Json<{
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

export async function finishDirectLargeFile(
  fileId: string,
  partSha1Array: string[]
): Promise<UploadedFile> {
  const { response, data } = await b2Json<{
    fileId?: string
    fileName?: string
    contentType?: string
    contentLength?: number
    uploadTimestamp?: number
  }>("b2_finish_large_file", { fileId, partSha1Array })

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
  await b2Json("b2_cancel_large_file", { fileId })
}

export async function getDirectFileInfo(fileId: string) {
  const { response, data } = await b2Json<{
    fileId?: string
    fileName?: string
    contentType?: string
    contentLength?: number
    uploadTimestamp?: number
    action?: string
    bucketId?: string
  }>("b2_get_file_info", { fileId })

  if (response.status === 404) return null
  if (!response.ok || !data.fileId || !data.fileName) {
    throw new Error(data.message || "Could not verify the uploaded file")
  }

  return data
}

export function encodeDirectFileName(objectKey: string) {
  return encodeB2FileName(objectKey)
}
