import { displayFileName } from "@/features/files/lib/display"

export const ZIP_DOWNLOAD_NAME = "gallery-backup.zip"

export function uniqueZipEntryNames(fileNames: string[]) {
  const used = new Set<string>()

  return fileNames.map((fileName) => {
    const base = displayFileName(fileName) || "download"
    if (!used.has(base)) {
      used.add(base)
      return base
    }

    const dot = base.lastIndexOf(".")
    const stem = dot > 0 ? base.slice(0, dot) : base
    const extension = dot > 0 ? base.slice(dot) : ""
    let index = 2
    let candidate = `${stem} (${index})${extension}`
    while (used.has(candidate)) {
      index += 1
      candidate = `${stem} (${index})${extension}`
    }
    used.add(candidate)
    return candidate
  })
}
