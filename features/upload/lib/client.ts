import type { UploadItem } from "@/features/upload/lib/types"
import { readFileTakenAt } from "@/features/upload/lib/taken-at"
import { isImageMedia, isMedia, isVideoMedia } from "@/lib/media"
import { fileFingerprint, getCheckpoint, removeCheckpoint, saveCheckpoint, type UploadCheckpoint } from "@/features/upload/lib/checkpoints"

export const RESUMABLE_UPLOAD_MIN_BYTES = 100 * 1024 * 1024

class UploadRequestError extends Error {
  constructor(message: string, public retryable: boolean) { super(message) }
}

async function retryTransient<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() }
    catch (error) {
      const retryable = error instanceof UploadRequestError
        ? error.retryable
        : error instanceof TypeError || (error instanceof DOMException && error.name === "TimeoutError")
      if (!retryable || attempt >= 2) throw error
      await new Promise(resolve => setTimeout(resolve, 300 * 2 ** attempt))
    }
  }
}

export const MEDIA_ACCEPT = "image/*,video/*"

export function isImageFile(file: File) {
  return isImageMedia(file.name, file.type)
}

export function isVideoFile(file: File) {
  return isVideoMedia(file.name, file.type)
}

export function isMediaFile(file: File) {
  return isMedia(file.name, file.type)
}

export function splitMediaFiles(files: File[]) {
  const accepted: File[] = []
  const rejected: File[] = []

  for (const file of files) {
    if (isMediaFile(file)) accepted.push(file)
    else rejected.push(file)
  }

  return { accepted, rejected }
}

export function createUploadItems(files: File[]): UploadItem[] {
  return files.map((file) => ({
    id: `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}`,
    file,
    status: "queued",
    progress: 0,
  }))
}

type AuthorizeResponse =
  | {
      mode: "simple"
      objectKey: string
      contentType: string
      takenAt: number
      uploadUrl: string
      authorizationToken: string
      encodedFileName: string
    }
  | {
      mode: "large"
      objectKey: string
      fileId: string
      contentType: string
      takenAt: number
      partSize: number
    }

async function readApiError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string
  } | null
  return payload?.error || fallback
}

async function postJson<T>(url: string, body: Record<string, unknown>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw new UploadRequestError(await readApiError(response, "Upload failed"), response.status === 408 || response.status === 429 || response.status >= 500)
  }

  return (await response.json()) as T
}

async function sha1Hex(data: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-1", data)
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

function xhrUpload(options: {
  url: string
  headers: Record<string, string>
  body: Blob
  onProgress: (loaded: number, total: number) => void
}) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", options.url)
    xhr.responseType = "json"
    xhr.timeout = 10 * 60 * 1000

    for (const [name, value] of Object.entries(options.headers)) {
      xhr.setRequestHeader(name, value)
    }

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return
      options.onProgress(event.loaded, event.total)
    }

    xhr.onload = () => {
      const payload = xhr.response as Record<string, unknown> | null
      if (xhr.status >= 200 && xhr.status < 300 && payload) {
        resolve(payload)
        return
      }

      const message =
        payload && typeof payload.message === "string"
          ? payload.message
          : "Upload failed"
      reject(new UploadRequestError(message, xhr.status === 408 || xhr.status === 429 || xhr.status >= 500))
    }

    xhr.onerror = () => reject(new UploadRequestError("Network error while uploading", true))
    xhr.ontimeout = () => reject(new UploadRequestError("Upload timed out. Retry to continue.", true))
    xhr.onabort = () => reject(new UploadRequestError("Upload cancelled", false))
    xhr.send(options.body)
  })
}

async function uploadSimpleFile(
  file: File,
  auth: Extract<AuthorizeResponse, { mode: "simple" }>,
  onProgress: (progress: number) => void
) {
  const body = await file.arrayBuffer()
  const sha1 = await sha1Hex(body)

  const uploaded = await xhrUpload({
    url: auth.uploadUrl,
    headers: {
      Authorization: auth.authorizationToken,
      "X-Bz-File-Name": auth.encodedFileName,
      "Content-Type": auth.contentType,
      "X-Bz-Content-Sha1": sha1,
      "X-Bz-Info-taken-at": encodeURIComponent(String(auth.takenAt)),
    },
    body: new Blob([body], { type: auth.contentType }),
    onProgress: (loaded, total) => {
      onProgress(Math.min(99, Math.round((loaded / total) * 100)))
    },
  })

  const fileId = typeof uploaded.fileId === "string" ? uploaded.fileId : ""
  if (!fileId) {
    throw new Error("Backblaze did not return a file id")
  }

  const complete = await postJson<{ file?: { fileName?: string } }>(
    "/api/upload/complete",
    {
      mode: "simple",
      objectKey: auth.objectKey,
      fileId,
      size: file.size,
    }
  )

  if (!complete.file?.fileName) {
    throw new Error("Upload could not be verified")
  }

  onProgress(100)

  return { fileName: complete.file.fileName }
}

async function uploadLargeFile(
  file: File,
  auth: Extract<AuthorizeResponse, { mode: "large" }>,
  onProgress: (progress: number) => void
) {
  const partSha1Array: string[] = []
  let uploadedBytes = 0

  try {
    let offset = 0
    let partNumber = 1

    while (offset < file.size) {
      const nextOffset = Math.min(offset + auth.partSize, file.size)
      const chunk = file.slice(offset, nextOffset)
      const bytes = await chunk.arrayBuffer()
      const sha1 = await sha1Hex(bytes)
      partSha1Array.push(sha1)

      const partTarget = await postJson<{
        uploadUrl?: string
        authorizationToken?: string
      }>("/api/upload/part", { fileId: auth.fileId })

      if (!partTarget.uploadUrl || !partTarget.authorizationToken) {
        throw new Error("Could not prepare that upload part")
      }

      const startBytes = uploadedBytes
      await xhrUpload({
        url: partTarget.uploadUrl,
        headers: {
          Authorization: partTarget.authorizationToken,
          "X-Bz-Part-Number": String(partNumber),
          "X-Bz-Content-Sha1": sha1,
        },
        body: chunk,
        onProgress: (loaded) => {
          const current = startBytes + loaded
          onProgress(Math.min(99, Math.round((current / file.size) * 100)))
        },
      })

      uploadedBytes += chunk.size
      offset = nextOffset
      partNumber += 1
    }

    const complete = await postJson<{ file?: { fileName?: string } }>(
      "/api/upload/complete",
      {
        mode: "large",
        objectKey: auth.objectKey,
        fileId: auth.fileId,
        size: file.size,
        partSha1Array,
      }
    )

    if (!complete.file?.fileName) {
      throw new Error("Upload could not be verified")
    }

    onProgress(100)
    return { fileName: complete.file.fileName }
  } catch (error) {
    await fetch("/api/upload/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ mode: "cancel", fileId: auth.fileId }),
    }).catch(() => undefined)
    throw error
  }
}

export async function uploadWithProgress(
  file: File,
  onProgress: (progress: number) => void
) {
  onProgress(0)
  if (file.size >= RESUMABLE_UPLOAD_MIN_BYTES) {
    return uploadResumableWithProgress(file, onProgress)
  }
  const takenAt = await readFileTakenAt(file)
  const authorized = await postJson<AuthorizeResponse>("/api/upload/authorize", {
    fileName: file.name,
    size: file.size,
    contentType: file.type || "b2/x-auto",
    lastModified: file.lastModified,
    takenAt,
  })

  if (authorized.mode === "large") {
    return uploadLargeFile(file, authorized, onProgress)
  }

  return uploadSimpleFile(file, authorized, onProgress)
}

type ResumableTarget = {
  mode: "large"
  sessionId: string
  partSize: number
  parts: { partNumber: number; contentLength: number; contentSha1: string }[]
}

type ResumableResponse = ResumableTarget | { file: { fileName: string } }

export async function uploadResumableWithProgress(file: File, onProgress: (value: number) => void) {
  const fingerprint = await fileFingerprint(file)
  const checkpoint = await getCheckpoint(fingerprint)
  let response: ResumableResponse
  if (checkpoint) {
    response = await retryTransient(() => postJson<ResumableResponse>("/api/upload/resume", {
      action: "resume", sessionId: checkpoint.sessionId, fingerprint,
    }))
  } else {
    response = await postJson<ResumableTarget>("/api/upload/resume", {
      action: "start", fileName: file.name, size: file.size,
      contentType: file.type || "b2/x-auto", lastModified: file.lastModified,
      takenAt: await readFileTakenAt(file), fingerprint,
    })
    if (!("file" in response)) {
      await saveCheckpoint({ fingerprint, sessionId: response.sessionId, fileName: file.name,
        size: file.size, lastModified: file.lastModified, createdAt: Date.now() })
    }
  }
  if ("file" in response) {
    await removeCheckpoint(fingerprint)
    onProgress(100)
    return response.file
  }
  const target = response
  if (!Number.isSafeInteger(target.partSize) || target.partSize <= 0) throw new Error("Invalid upload part size")
  const parts = new Map(target.parts.map(part => [part.partNumber, part]))
  // Re-hash every existing part before skipping it; a reselected file must match.
  for (let offset = 0, number = 1; offset < file.size; number++) {
    const end = Math.min(file.size, offset + target.partSize)
    const chunk = file.slice(offset, end)
    const hash = await sha1Hex(await chunk.arrayBuffer())
    const stored = parts.get(number)
    if (stored) {
      if (stored.contentLength !== chunk.size || stored.contentSha1.toLowerCase() !== hash) {
        throw new Error("This file differs from the original upload. Cancel it and choose the original file.")
      }
    } else {
      await retryTransient(async () => {
        const part = await postJson<{ uploadUrl: string; authorizationToken: string }>("/api/upload/resume", {
          action: "part", sessionId: target.sessionId,
        })
        await xhrUpload({ url: part.uploadUrl, body: chunk,
          headers: { Authorization: part.authorizationToken, "X-Bz-Part-Number": String(number), "X-Bz-Content-Sha1": hash },
          onProgress: loaded => onProgress(Math.min(99, Math.round((offset + loaded) / file.size * 100))),
        })
      })
    }
    offset = end
    onProgress(Math.min(99, Math.round(offset / file.size * 100)))
  }
  const complete = await retryTransient(() => postJson<{ file: { fileName: string } }>("/api/upload/resume", {
    action: "complete", sessionId: target.sessionId,
  }))
  if (!complete.file?.fileName) throw new Error("Upload could not be verified")
  await removeCheckpoint(fingerprint)
  onProgress(100)
  return complete.file
}

export async function cancelUploadCheckpoint(checkpoint: UploadCheckpoint) {
  try {
    await postJson("/api/upload/resume", { action: "cancel", sessionId: checkpoint.sessionId })
  } catch (error) {
    // Unknown sessions have already been cleaned up by the maintenance job.
    if (!(error instanceof UploadRequestError) || error.message !== "Upload session not found") throw error
  }
  await removeCheckpoint(checkpoint.fingerprint)
}
