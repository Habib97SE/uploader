import {
  isPlausibleTimestamp,
  timestampFromUnknown,
} from "@/lib/taken-at"

export async function readFileTakenAt(file: File) {
  try {
    const exifr = await import("exifr")
    const data = (await exifr.parse(file, {
      reviveValues: true,
      translateKeys: true,
    })) as Record<string, unknown> | undefined

    const keys = [
      "DateTimeOriginal",
      "CreateDate",
      "MediaCreateDate",
      "DateTime",
      "ModifyDate",
    ]

    for (const key of keys) {
      const timestamp = timestampFromUnknown(data?.[key])
      if (timestamp) return timestamp
    }
  } catch {
    // Fall back to the file's last modified time.
  }

  if (isPlausibleTimestamp(file.lastModified)) {
    return file.lastModified
  }

  return Date.now()
}
