import { afterEach, describe, expect, test, vi } from "vitest"

import {
  isPlausibleTimestamp,
  parseStoredTakenAt,
  timestampFromUnknown,
} from "@/lib/taken-at"

afterEach(() => {
  vi.useRealTimers()
})

const TAKEN_AT = new Date(2019, 6, 4, 15, 16, 17).getTime()

describe("timestampFromUnknown", () => {
  test("accepts Date, number, ISO, and EXIF colon timestamps", () => {
    expect(timestampFromUnknown(new Date(TAKEN_AT))).toBe(TAKEN_AT)
    expect(timestampFromUnknown(TAKEN_AT)).toBe(TAKEN_AT)
    expect(timestampFromUnknown(new Date(TAKEN_AT).toISOString())).toBe(TAKEN_AT)
    expect(timestampFromUnknown("2019:07:04 15:16:17")).toBe(TAKEN_AT)
  })

  test("rejects implausible or unreadable values", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T12:00:00.000Z"))

    expect(timestampFromUnknown("1989:12:31 23:59:59")).toBeNull()
    expect(timestampFromUnknown("1980-01-01T00:00:00.000Z")).toBeNull()
    expect(timestampFromUnknown("nope")).toBeNull()
    expect(timestampFromUnknown(0)).toBeNull()
    expect(
      timestampFromUnknown(Date.now() + 1000 * 60 * 60 * 48)
    ).toBeNull()
  })
})

describe("isPlausibleTimestamp", () => {
  test("accepts timestamps from 1990 through one day ahead", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T12:00:00.000Z"))

    expect(isPlausibleTimestamp(Date.UTC(1990, 0, 1))).toBe(true)
    expect(isPlausibleTimestamp(Date.now() + 1000 * 60 * 60 * 24)).toBe(true)
    expect(isPlausibleTimestamp(Date.UTC(1989, 11, 31))).toBe(false)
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
