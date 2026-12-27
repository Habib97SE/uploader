import { storage } from "@/lib/storage"

export function downloadFile(fileName: string, range?: string | null) {
  return storage.downloadFile(fileName, range)
}

export function downloadObject(fileName: string, range?: string | null) {
  return storage.downloadObject(fileName, range)
}

export function listFiles() {
  return storage.listFiles()
}

export function listObjects() {
  return storage.listObjects()
}

export function deleteFile(fileName: string, fileId: string) {
  return storage.deleteFile(fileName, fileId)
}

export { isSafeObjectKey } from "@/lib/storage"
export type { StoredFile } from "@/lib/storage"
