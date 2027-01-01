export type StoredFile = {
  fileId: string
  fileName: string
  contentType: string
  contentLength: number
  uploadedAt: number
  takenAt: number
}

export type UploadedFile = {
  fileId: string
  fileName: string
  contentType: string
  contentLength: number
  uploadedAt: number
}

export type UploadedFileInfo = {
  fileId?: string
  fileName?: string
  contentType?: string
  contentLength?: number
  uploadTimestamp?: number
  action?: string
  bucketId?: string
}

export type SimpleUploadTarget = {
  uploadUrl: string
  authorizationToken: string
}

export type LargeUploadStart = {
  fileId: string
  fileName: string
}

export type LargeUploadRequest = {
  objectKey: string
  contentType: string
  takenAt: number
}

export type UploadedPart = {
  partNumber: number
  contentLength: number
  contentSha1: string
}

/**
 * Shared contract for every bucket provider.
 *
 * Switch providers by constructing a different class in `lib/storage/index.ts`.
 * Call sites keep using the same method names on `storage`.
 */
export interface BucketStorage {
  getDisplayName(): string
  listFiles(): Promise<StoredFile[]>
  listObjects(): Promise<StoredFile[]>
  downloadObject(fileName: string, range?: string | null): Promise<Response>
  downloadFile(fileName: string, range?: string | null): Promise<Response>
  deleteFile(fileName: string, fileId: string): Promise<void>
  deleteObject(fileName: string, fileId: string): Promise<void>
  createSimpleUploadTarget(): Promise<SimpleUploadTarget>
  startLargeUpload(options: LargeUploadRequest): Promise<LargeUploadStart>
  getLargeUploadPartTarget(fileId: string): Promise<SimpleUploadTarget>
  listLargeUploadParts(fileId: string): Promise<UploadedPart[]>
  finishLargeUpload(
    fileId: string,
    partSha1Array: string[]
  ): Promise<UploadedFile>
  cancelLargeUpload(fileId: string): Promise<void>
  getUploadedFileInfo(fileId: string): Promise<UploadedFileInfo | null>
  encodeUploadFileName(objectKey: string): string
}
