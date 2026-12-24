const MIN_TAKEN_AT = Date.UTC(1990, 0, 1)

function isPlausibleTimestamp(value: number) {
  return (
    Number.isFinite(value) &&
    value >= MIN_TAKEN_AT &&
    value <= Date.now() + 1000 * 60 * 60 * 24
  )
}

function timestampFromUnknown(value: unknown) {
  if (value instanceof Date) {
    const time = value.getTime()
    return isPlausibleTimestamp(time) ? time : null
  }

  if (typeof value === "number") {
    return isPlausibleTimestamp(value) ? value : null
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value)
    return isPlausibleTimestamp(parsed) ? parsed : null
  }

  return null
}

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
