/** @vitest-environment node */
import { afterEach, describe, expect, test, vi } from "vitest"

import { resolveClientTakenAt } from "@/features/upload/server/taken-at"

afterEach(() => {
  vi.useRealTimers()
})

const TAKEN_AT = new Date(2019, 6, 4, 15, 16, 17).getTime()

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
