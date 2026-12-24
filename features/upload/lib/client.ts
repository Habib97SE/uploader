import type { UploadItem } from "@/features/upload/lib/types"
import { readFileTakenAt } from "@/features/upload/lib/taken-at"

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

export const MEDIA_ACCEPT = "image/*,video/*"

const MEDIA_EXTENSION = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tif?f|mov|mp4|m4v|webm)$/i

export function isImageFile(file: File) {
  return file.type.startsWith("image/") || /\.(jpe?g|png|gif|webp|heic|heif|bmp|tif?f)$/i.test(file.name)
}

export function isVideoFile(file: File) {
  return file.type.startsWith("video/") || /\.(mov|mp4|m4v|webm)$/i.test(file.name)
}

export function isMediaFile(file: File) {
  return isImageFile(file) || isVideoFile(file) || MEDIA_EXTENSION.test(file.name)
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
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw new Error(await readApiError(response, "Upload failed"))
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
      reject(new Error(message))
    }

    xhr.onerror = () => reject(new Error("Network error while uploading"))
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
      onProgress(Math.round((loaded / total) * 100))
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
