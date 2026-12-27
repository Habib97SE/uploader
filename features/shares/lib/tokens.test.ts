import { describe, expect, test } from "vitest"

import {
  isShareId,
  isShareToken,
  shareMediaPath,
  sharePath,
  shareThumbPath,
} from "@/features/shares/lib/tokens"

describe("share tokens", () => {
  test("accepts a 32-byte base64url token", () => {
    expect(isShareToken("a".repeat(43))).toBe(true)
    expect(isShareToken("short")).toBe(false)
    expect(isShareToken("../secret")).toBe(false)
  })

  test("builds public paths", () => {
    expect(sharePath("abc")).toBe("/s/abc")
    expect(shareMediaPath("abc")).toBe("/api/shares/abc/media")
    expect(shareMediaPath("abc", "2024-06-15/1-holiday.jpg")).toBe(
      "/api/shares/abc/media?fileName=2024-06-15%2F1-holiday.jpg"
    )
    expect(shareThumbPath("abc", "2024-06-15/1-holiday.jpg")).toBe(
      "/api/shares/abc/thumb?fileName=2024-06-15%2F1-holiday.jpg"
    )
    expect(isShareId("abcdEFGH_12-3")).toBe(true)
    expect(isShareId("no")).toBe(false)
  })
})
