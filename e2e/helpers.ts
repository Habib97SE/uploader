import { jpegWithoutExif } from "../test/exif-jpeg"

export const APP_PORT = process.env.E2E_PORT || "3100"
export const AUTH_PORT = process.env.E2E_AUTH_PORT || "3101"
export const ERROR_PORT = process.env.E2E_ERROR_PORT || "3102"
export const MOCK_B2_PORT = process.env.E2E_B2_PORT || "3199"

export const APP_URL = `http://localhost:${APP_PORT}`
export const AUTH_URL = `http://localhost:${AUTH_PORT}`
export const ERROR_URL = `http://localhost:${ERROR_PORT}`
export const MOCK_B2_URL = `http://127.0.0.1:${MOCK_B2_PORT}`

export const E2E_RECOVERY_CODE = "ABCD-EFGH-JK23"
export const HOLIDAY_FILE = "2024-06-15/1-holiday.jpg"
export const HOLIDAY_NAME = "holiday.jpg"
export const CLIP_FILE = "2024-06-16/1-clip.mp4"
export const CLIP_NAME = "clip.mp4"

export function todayStamp(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return {
    year,
    month,
    day,
    monthDay: `${month}-${day}`,
    dateKey: `${year}-${month}-${day}`,
    takenAt: new Date(year, date.getMonth(), date.getDate(), 9, 0, 0).getTime(),
  }
}

export function todayFileName(date = new Date()) {
  const { dateKey } = todayStamp(date)
  return `${dateKey}/1-today.jpg`
}

export function jpegFile(name = "holiday.jpg") {
  return {
    name,
    mimeType: "image/jpeg",
    buffer: jpegWithoutExif(),
  }
}

export function textFile(name = "notes.txt") {
  return {
    name,
    mimeType: "text/plain",
    buffer: Buffer.from("not a photo"),
  }
}
