import { displayFileName } from "@/features/files/lib/display"

export function downloadUrl(fileName: string) {
  return `/api/files/download?fileName=${encodeURIComponent(fileName)}`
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
  return `attachment; filename="${asciiFileName(name)}"; filename*=UTF-8''${encodeRfc5987(name)}`
}
