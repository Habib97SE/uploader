import { storage } from "@/lib/storage"
import { excludeTrashed, isTrashed } from "@/features/trash/server/records"

export async function downloadFile(fileName: string, range?: string | null) {
  if (await isTrashed(fileName)) return new Response(null, { status: 404 })
  return storage.downloadFile(fileName, range)
}

export async function downloadObject(fileName: string, range?: string | null) {
  if (await isTrashed(fileName)) return new Response(null, { status: 404 })
  return storage.downloadObject(fileName, range)
}

export async function listFiles() {
  return excludeTrashed(await storage.listFiles())
}

export async function listObjects() {
  return excludeTrashed(await storage.listObjects())
}

export function deleteFile(fileName: string, fileId: string) {
  return storage.deleteFile(fileName, fileId)
}

export { isSafeObjectKey } from "@/lib/storage"
export type { StoredFile } from "@/lib/storage"
