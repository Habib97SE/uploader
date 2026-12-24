export type UploadStatus = "queued" | "uploading" | "done" | "error"

export type UploadItem = {
  id: string
  file: File
  status: UploadStatus
  progress: number
  storedName?: string
  error?: string
}

export type UploadedFile = {
  fileId: string
  fileName: string
  contentType: string
  contentLength: number
  uploadedAt: number
}
