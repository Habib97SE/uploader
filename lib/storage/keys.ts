export function sanitizeFileName(fileName: string) {
  const baseName = fileName.split(/[/\\]/).pop()?.trim() || "file"
  return baseName.replace(/[\u0000-\u001F]/g, "")
}

export function buildObjectKey(fileName: string) {
  const now = new Date()
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, "0")
  const day = String(now.getUTCDate()).padStart(2, "0")
  return `${year}-${month}-${day}/${Date.now()}-${sanitizeFileName(fileName)}`
}

export function isSafeObjectKey(fileName: string) {
  return (
    fileName.length > 0 &&
    fileName.length <= 1024 &&
    !fileName.startsWith("/") &&
    !fileName.includes("..") &&
    !fileName.includes("\\")
  )
}
