import type { UploadItem } from "@/features/upload/lib/types"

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

export function uploadWithProgress(
  file: File,
  onProgress: (progress: number) => void
) {
  return new Promise<{ fileName: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", "/api/upload")
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name))
    xhr.setRequestHeader("X-File-Type", file.type || "b2/x-auto")
    xhr.setRequestHeader("X-File-Last-Modified", String(file.lastModified || 0))
    xhr.responseType = "json"

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return
      onProgress(Math.round((event.loaded / event.total) * 100))
    }

    xhr.onload = () => {
      const payload = xhr.response as
        | { file?: { fileName?: string }; error?: string }
        | null

      if (xhr.status >= 200 && xhr.status < 300 && payload?.file?.fileName) {
        resolve({ fileName: payload.file.fileName })
        return
      }

      reject(new Error(payload?.error || "Upload failed"))
    }

    xhr.onerror = () => reject(new Error("Network error while uploading"))
    xhr.send(file)
  })
}
