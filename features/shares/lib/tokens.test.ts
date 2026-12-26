import { describe, expect, test } from "vitest"

import {
  isShareId,
  isShareToken,
  shareMediaPath,
  sharePath,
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
    expect(isShareId("abcdEFGH_12-3")).toBe(true)
    expect(isShareId("no")).toBe(false)
  })
})
