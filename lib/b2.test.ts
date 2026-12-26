/** @vitest-environment node */
import { afterEach, describe, expect, test, vi } from "vitest"

import {
  buildObjectKey,
  encodeB2FileName,
  getAuthorizeUrl,
  isSafeObjectKey,
  sanitizeFileName,
} from "@/lib/b2"

afterEach(() => {
  vi.useRealTimers()
})

describe("sanitizeFileName", () => {
  test("keeps a simple photo name", () => {
    expect(sanitizeFileName("holiday.jpg")).toBe("holiday.jpg")
  })

  test("strips directory prefixes from unix and windows paths", () => {
    expect(sanitizeFileName("vacation/holiday.jpg")).toBe("holiday.jpg")
    expect(sanitizeFileName("C:\\\\Users\\\\me\\\\holiday.jpg")).toBe(
      "holiday.jpg"
    )
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd")
  })

  test("removes control characters", () => {
    expect(sanitizeFileName("holi\u0000day\n.jpg")).toBe("holiday.jpg")
  })

  test("trims surrounding whitespace", () => {
    expect(sanitizeFileName("  holiday.jpg  ")).toBe("holiday.jpg")
  })

  test("falls back to file when the name is empty after sanitizing", () => {
    expect(sanitizeFileName("")).toBe("file")
    expect(sanitizeFileName("///")).toBe("file")
    expect(sanitizeFileName("   ")).toBe("file")
  })
})

describe("buildObjectKey", () => {
  test("stores files under the UTC day with a timestamp prefix", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T23:30:00.000Z"))

    const key = buildObjectKey("holiday.jpg")

    expect(key).toBe(`2024-06-15/${Date.parse("2024-06-15T23:30:00.000Z")}-holiday.jpg`)
  })

  test("uses the UTC date even when local time is the previous day", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-01-01T00:30:00.000Z"))

    expect(buildObjectKey("new-year.jpg").startsWith("2024-01-01/")).toBe(true)
  })

  test("sanitizes the original file name before storing it", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T12:00:00.000Z"))

    expect(buildObjectKey("../secret/photo.jpg")).toMatch(
      /^2024-06-15\/\d+-photo\.jpg$/
    )
  })
})

describe("isSafeObjectKey", () => {
  test("accepts dated object keys used by uploads", () => {
    expect(isSafeObjectKey("2024-06-15/1718452800000-holiday.jpg")).toBe(true)
  })

  test("rejects empty, oversized, and absolute keys", () => {
    expect(isSafeObjectKey("")).toBe(false)
    expect(isSafeObjectKey("a".repeat(1025))).toBe(false)
    expect(isSafeObjectKey("/2024-06-15/photo.jpg")).toBe(false)
  })

  test("accepts a key at the 1024 character limit", () => {
    expect(isSafeObjectKey("a".repeat(1024))).toBe(true)
  })

  test("blocks path traversal and windows separators", () => {
    expect(isSafeObjectKey("2024-06-15/../secret.jpg")).toBe(false)
    expect(isSafeObjectKey("2024-06-15/..")).toBe(false)
    expect(isSafeObjectKey("folder\\photo.jpg")).toBe(false)
  })
})

describe("encodeB2FileName", () => {
  test("encodes reserved characters but keeps path separators", () => {
    expect(encodeB2FileName("2024-06-15/1718452800000-holiday photo.jpg")).toBe(
      "2024-06-15/1718452800000-holiday%20photo.jpg"
    )
  })

  test("encodes unicode and hash characters", () => {
    expect(encodeB2FileName("2024-06-15/café#1.jpg")).toBe(
      "2024-06-15/caf%C3%A9%231.jpg"
    )
  })
})

describe("getAuthorizeUrl", () => {
  const originalUrl = process.env.BLACKBLAZE_AUTHORIZE_URL

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.BLACKBLAZE_AUTHORIZE_URL
    else process.env.BLACKBLAZE_AUTHORIZE_URL = originalUrl
  })

  test("defaults to the Backblaze authorize endpoint", () => {
    delete process.env.BLACKBLAZE_AUTHORIZE_URL
    expect(getAuthorizeUrl()).toBe(
      "https://api.backblazeb2.com/b2api/v3/b2_authorize_account"
    )
  })

  test("allows a loopback mock outside production", () => {
    process.env.BLACKBLAZE_AUTHORIZE_URL =
      "http://127.0.0.1:3199/b2api/v3/b2_authorize_account"
    expect(getAuthorizeUrl()).toBe(
      "http://127.0.0.1:3199/b2api/v3/b2_authorize_account"
    )
  })

  test("rejects a non-Backblaze authorize host", () => {
    process.env.BLACKBLAZE_AUTHORIZE_URL = "https://evil.example/authorize"
    expect(() => getAuthorizeUrl()).toThrow(
      "BLACKBLAZE_AUTHORIZE_URL must be the Backblaze authorize endpoint"
    )
  })
})
