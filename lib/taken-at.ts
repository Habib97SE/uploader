const MIN_TAKEN_AT = Date.UTC(1990, 0, 1)

export function isPlausibleTimestamp(value: number) {
  return (
    Number.isFinite(value) &&
    value >= MIN_TAKEN_AT &&
    value <= Date.now() + 1000 * 60 * 60 * 24
  )
}

export function timestampFromUnknown(value: unknown) {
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
      .match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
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

export function parseStoredTakenAt(value: string | undefined) {
  if (!value) return 0
  const numeric = Number(value)
  if (isPlausibleTimestamp(numeric)) return numeric
  const parsed = Date.parse(value)
  return isPlausibleTimestamp(parsed) ? parsed : 0
}
