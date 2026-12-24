import exifr from "exifr"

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
    const exifMatch = value
      .trim()
      .match(
        /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/
      )
    if (exifMatch) {
      const [, year, month, day, hour, minute, second] = exifMatch
      const time = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second)
      ).getTime()
      return isPlausibleTimestamp(time) ? time : null
    }

    const parsed = Date.parse(value)
    return isPlausibleTimestamp(parsed) ? parsed : null
  }

  return null
}

function firstTimestamp(
  data: Record<string, unknown> | undefined,
  keys: string[]
) {
  if (!data) return null
  for (const key of keys) {
    const timestamp = timestampFromUnknown(data[key])
    if (timestamp) return timestamp
  }
  return null
}

export async function readExifTakenAt(body: Buffer) {
  try {
    const data = (await exifr.parse(body, {
      reviveValues: true,
      translateKeys: true,
    })) as Record<string, unknown> | undefined

    return firstTimestamp(data, [
      "DateTimeOriginal",
      "36867",
      "CreateDate",
      "36868",
      "MediaCreateDate",
      "DateTime",
      "306",
      "ModifyDate",
    ])
  } catch {
    return null
  }
}

export async function resolveTakenAt(
  body: Buffer,
  lastModifiedHeader: string | null
) {
  const fromExif = await readExifTakenAt(body)
  if (fromExif) return fromExif

  const lastModified = Number(lastModifiedHeader)
  if (isPlausibleTimestamp(lastModified)) return lastModified

  return Date.now()
}

export function resolveClientTakenAt(
  takenAt: unknown,
  lastModified: unknown
) {
  const fromClient = timestampFromUnknown(takenAt)
  if (fromClient) return fromClient

  const fromLastModified = timestampFromUnknown(
    typeof lastModified === "string" ? Number(lastModified) : lastModified
  )
  if (fromLastModified) return fromLastModified

  return Date.now()
}

export function parseStoredTakenAt(value: string | undefined) {
  if (!value) return 0
  const numeric = Number(value)
  if (isPlausibleTimestamp(numeric)) return numeric
  const parsed = Date.parse(value)
  return isPlausibleTimestamp(parsed) ? parsed : 0
}
