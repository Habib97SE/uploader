import type { StoredFile } from "@/features/files/lib/types"
import { isImageMedia, isVideoMedia } from "@/lib/media"

export function displayFileName(fileName: string) {
  const baseName = fileName.split("/").pop() || fileName
  return baseName.replace(/^\d+-/, "")
}

export function fileTimestamp(file: StoredFile) {
  return file.takenAt || file.uploadedAt
}

function localDateParts(timestamp: number) {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return { year, month, day }
}

export function fileDateKey(file: StoredFile) {
  const timestamp = fileTimestamp(file)
  if (!timestamp) return "Unknown date"
  const { year, month, day } = localDateParts(timestamp)
  return `${year}-${month}-${day}`
}

export function fileMonthKey(file: StoredFile) {
  const dateKey = fileDateKey(file)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "Unknown month"
  return dateKey.slice(0, 7)
}

export function fileYearKey(file: StoredFile) {
  const dateKey = fileDateKey(file)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "Unknown year"
  return dateKey.slice(0, 4)
}

export function monthDayKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${month}-${day}`
}

export function isValidMonthDay(value: string) {
  if (!/^\d{2}-\d{2}$/.test(value)) return false
  const [month, day] = value.split("-").map(Number)
  const probe = new Date(2024, month - 1, day)
  return probe.getMonth() === month - 1 && probe.getDate() === day
}

export function formatUploadedAt(timestamp: number) {
  if (!timestamp) return "Unknown time"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp))
}

export function formatFileMoment(file: StoredFile) {
  const timestamp = fileTimestamp(file)
  if (!timestamp) return "Unknown time"
  const label = file.takenAt ? "Taken" : "Uploaded"
  return `${label} ${formatUploadedAt(timestamp)}`
}

export function formatDateHeading(dateKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey
  const [year, month, day] = dateKey.split("-").map(Number)
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(year, month - 1, day))
}

export function formatMonthHeading(monthKey: string) {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey
  const [year, month] = monthKey.split("-").map(Number)
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1))
}

export function formatMonthRailLabel(monthKey: string) {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey
  const [year, month] = monthKey.split("-").map(Number)
  return new Intl.DateTimeFormat("en", {
    month: "short",
  }).format(new Date(year, month - 1, 1))
}

export function formatMonthDayLabel(monthDay: string) {
  if (!isValidMonthDay(monthDay)) return monthDay
  const [month, day] = monthDay.split("-").map(Number)
  return new Intl.DateTimeFormat("en", {
    month: "long",
    day: "numeric",
  }).format(new Date(2024, month - 1, day))
}

export function previewUrl(fileName: string) {
  return `/api/files/preview?fileName=${encodeURIComponent(fileName)}`
}

export function thumbUrl(fileName: string) {
  return `/api/files/thumb?fileName=${encodeURIComponent(fileName)}`
}

export function isImageContent(
  file: Pick<StoredFile, "fileName" | "contentType">
) {
  return isImageMedia(file.fileName, file.contentType)
}

export function isVideoContent(
  file: Pick<StoredFile, "fileName" | "contentType">
) {
  return isVideoMedia(file.fileName, file.contentType)
}

export function summarizeFiles(files: StoredFile[]) {
  let photos = 0
  let videos = 0
  let bytes = 0

  for (const file of files) {
    bytes += file.contentLength
    if (isVideoContent(file)) videos += 1
    else if (isImageContent(file)) photos += 1
  }

  return {
    files: files.length,
    photos,
    videos,
    bytes,
  }
}

export function filesOnMonthDay(files: StoredFile[], monthDay: string) {
  return files.filter((file) => fileDateKey(file).slice(5) === monthDay)
}

export function groupFilesByDate(files: StoredFile[]) {
  const groups = new Map<string, StoredFile[]>()

  for (const file of files) {
    const key = fileDateKey(file)
    const current = groups.get(key) ?? []
    current.push(file)
    groups.set(key, current)
  }

  return [...groups.entries()].sort(([left], [right]) =>
    right.localeCompare(left)
  )
}

export function groupFilesByMonth(files: StoredFile[]) {
  const months = new Map<string, StoredFile[]>()

  for (const file of files) {
    const key = fileMonthKey(file)
    const current = months.get(key) ?? []
    current.push(file)
    months.set(key, current)
  }

  return [...months.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([monthKey, monthFiles]) => ({
      monthKey,
      days: groupFilesByDate(monthFiles),
    }))
}

export function groupFilesByYear(files: StoredFile[]) {
  const groups = new Map<string, StoredFile[]>()

  for (const file of files) {
    const key = fileYearKey(file)
    const current = groups.get(key) ?? []
    current.push(file)
    groups.set(key, current)
  }

  return [...groups.entries()].sort(([left], [right]) =>
    right.localeCompare(left)
  )
}

export function filesInDisplayOrder(
  files: StoredFile[],
  grouping: "month" | "year" | "date" = "month"
) {
  if (grouping === "year") {
    return groupFilesByYear(files).flatMap(([, yearFiles]) => yearFiles)
  }

  if (grouping === "date") {
    return groupFilesByDate(files).flatMap(([, groupedFiles]) => groupedFiles)
  }

  return groupFilesByMonth(files).flatMap(({ days }) =>
    days.flatMap(([, groupedFiles]) => groupedFiles)
  )
}

export function listMonthKeys(files: StoredFile[]) {
  return groupFilesByMonth(files).map((group) => group.monthKey)
}

export function listYearKeys(files: StoredFile[]) {
  return groupFilesByYear(files).map(([year]) => year)
}
