import { displayFileName } from "@/features/files/lib/display"
import {
  MAX_SELECTED_FILES,
  parseSelectedFileNames,
} from "@/features/files/lib/selection"
import { ZIP_DOWNLOAD_NAME } from "@/features/files/lib/zip"

export const MAX_DOWNLOAD_FILES = MAX_SELECTED_FILES

export function downloadUrl(fileName: string) {
  return `/api/files/download?fileName=${encodeURIComponent(fileName)}`
}

export function bulkDownloadUrl(fileNames: string[]) {
  if (fileNames.length === 1) return downloadUrl(fileNames[0] ?? "")
  const params = new URLSearchParams()
  for (const fileName of fileNames) {
    params.append("fileName", fileName)
  }
  return `/api/files/download?${params.toString()}`
}

export function downloadFileName(fileNames: string[]) {
  if (fileNames.length === 1) {
    return displayFileName(fileNames[0] ?? "") || "download"
  }
  return ZIP_DOWNLOAD_NAME
}

export function parseDownloadFileNames(values: string[]) {
  return parseSelectedFileNames(
    values,
    `Download at most ${MAX_DOWNLOAD_FILES} files at a time`
  )
}

function asciiFileName(fileName: string) {
  const cleaned = fileName
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\]/g, "_")
    .trim()
  return cleaned || "download"
}

function encodeRfc5987(fileName: string) {
  return encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  )
}

export function attachmentDisposition(fileName: string) {
  const name = displayFileName(fileName) || "download"
  return namedAttachmentDisposition(name)
}

export function namedAttachmentDisposition(name: string) {
  const fileName = name.trim() || "download"
  return `attachment; filename="${asciiFileName(fileName)}"; filename*=UTF-8''${encodeRfc5987(fileName)}`
}
