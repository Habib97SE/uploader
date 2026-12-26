import { describe, expect, test } from "vitest"

import {
  expiresAtFromPreset,
  isShareActive,
  resolveShareExpiry,
} from "@/features/shares/lib/expiry"

describe("share expiry", () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0)

  test("computes preset expiries from now", () => {
    expect(expiresAtFromPreset("1d", now)).toBe(now + 24 * 60 * 60 * 1000)
    expect(expiresAtFromPreset("7d", now)).toBe(now + 7 * 24 * 60 * 60 * 1000)
    expect(expiresAtFromPreset("30d", now)).toBe(now + 30 * 24 * 60 * 60 * 1000)
    expect(expiresAtFromPreset("never", now)).toBeNull()

    const yearLater = new Date(now)
    yearLater.setFullYear(yearLater.getFullYear() + 1)
    expect(expiresAtFromPreset("1y", now)).toBe(yearLater.getTime())
  })

  test("accepts a future custom expiry and rejects past or missing values", () => {
    expect(resolveShareExpiry("custom", now + 60_000, now)).toBe(now + 60_000)
    expect(() => resolveShareExpiry("custom", now - 1, now)).toThrow(
      "Custom expiry must be in the future"
    )
    expect(() => resolveShareExpiry("custom", "nope", now)).toThrow(
      "Enter a custom expiry date and time"
    )
    expect(() => resolveShareExpiry("later", now, now)).toThrow(
      "Choose when this link should expire"
    )
  })

  test("treats revoked or expired shares as inactive", () => {
    expect(isShareActive(null, null, now)).toBe(true)
    expect(isShareActive(now + 1, null, now)).toBe(true)
    expect(isShareActive(now, null, now)).toBe(false)
    expect(isShareActive(null, now, now)).toBe(false)
  })
})
