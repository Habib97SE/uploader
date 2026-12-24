/** @vitest-environment node */
import { afterEach, describe, expect, test, vi } from "vitest"

import {
  parseStoredTakenAt,
  readExifTakenAt,
  resolveClientTakenAt,
  resolveTakenAt,
} from "@/features/upload/server/taken-at"
import { jpegWithDateTimeOriginal, jpegWithoutExif } from "@/test/exif-jpeg"

afterEach(() => {
  vi.useRealTimers()
})

const TAKEN_AT = new Date(2019, 6, 4, 15, 16, 17).getTime()

describe("readExifTakenAt", () => {
  test("reads DateTimeOriginal from a JPEG", async () => {
    const body = jpegWithDateTimeOriginal("2019:07:04 15:16:17")
    await expect(readExifTakenAt(body)).resolves.toBe(TAKEN_AT)
  })

  test("returns null when the photo has no EXIF timestamp", async () => {
    await expect(readExifTakenAt(jpegWithoutExif())).resolves.toBeNull()
  })

  test("returns null for unreadable bytes instead of throwing", async () => {
    await expect(readExifTakenAt(Buffer.from("not-an-image"))).resolves.toBeNull()
  })

  test("rejects EXIF dates before 1990", async () => {
    const body = jpegWithDateTimeOriginal("1989:12:31 23:59:59")
    await expect(readExifTakenAt(body)).resolves.toBeNull()
  })
})

describe("resolveTakenAt", () => {
  test("prefers EXIF over the last-modified header", async () => {
    const body = jpegWithDateTimeOriginal("2019:07:04 15:16:17")
    const lastModified = String(new Date(2020, 0, 2, 3, 4, 5).getTime())

    await expect(resolveTakenAt(body, lastModified)).resolves.toBe(TAKEN_AT)
  })

  test("falls back to a plausible last-modified header", async () => {
    const lastModified = new Date(2021, 4, 6, 7, 8, 9).getTime()
    await expect(
      resolveTakenAt(jpegWithoutExif(), String(lastModified))
    ).resolves.toBe(lastModified)
  })

  test("falls back to now when EXIF and last-modified are missing or invalid", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T12:00:00.000Z"))

    await expect(resolveTakenAt(jpegWithoutExif(), null)).resolves.toBe(
      Date.now()
    )
    await expect(resolveTakenAt(jpegWithoutExif(), "nope")).resolves.toBe(
      Date.now()
    )
    await expect(resolveTakenAt(jpegWithoutExif(), "0")).resolves.toBe(Date.now())
  })

  test("rejects last-modified values more than a day in the future", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T12:00:00.000Z"))
    const tooFar = Date.now() + 1000 * 60 * 60 * 48

    await expect(
      resolveTakenAt(jpegWithoutExif(), String(tooFar))
    ).resolves.toBe(Date.now())
  })
})

describe("resolveClientTakenAt", () => {
  test("uses a numeric client timestamp", () => {
    expect(resolveClientTakenAt(TAKEN_AT, Date.now())).toBe(TAKEN_AT)
  })

  test("uses a Date or ISO string from the client", () => {
    const date = new Date(TAKEN_AT)
    expect(resolveClientTakenAt(date, null)).toBe(TAKEN_AT)
    expect(resolveClientTakenAt(date.toISOString(), null)).toBe(TAKEN_AT)
  })

  test("falls back to lastModified when takenAt is missing", () => {
    const lastModified = new Date(2022, 2, 3, 4, 5, 6).getTime()
    expect(resolveClientTakenAt(undefined, lastModified)).toBe(lastModified)
    expect(resolveClientTakenAt("bad", String(lastModified))).toBe(lastModified)
  })

  test("falls back to now when neither timestamp is plausible", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T12:00:00.000Z"))

    expect(resolveClientTakenAt(null, null)).toBe(Date.now())
    expect(resolveClientTakenAt(0, -1)).toBe(Date.now())
    expect(resolveClientTakenAt("1980-01-01T00:00:00.000Z", "nope")).toBe(
      Date.now()
    )
  })
})

describe("parseStoredTakenAt", () => {
  test("parses numeric and ISO stored values", () => {
    expect(parseStoredTakenAt(String(TAKEN_AT))).toBe(TAKEN_AT)
    expect(parseStoredTakenAt(new Date(TAKEN_AT).toISOString())).toBe(TAKEN_AT)
  })

  test("returns 0 for missing or implausible values so grouping can fall back", () => {
    expect(parseStoredTakenAt(undefined)).toBe(0)
    expect(parseStoredTakenAt("")).toBe(0)
    expect(parseStoredTakenAt("not-a-date")).toBe(0)
    expect(parseStoredTakenAt(String(Date.UTC(1980, 0, 1)))).toBe(0)
  })
})
