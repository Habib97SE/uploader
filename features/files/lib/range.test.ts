import { describe, expect, test } from "vitest"

import {
  normalizeContentRange,
  requestedByteRange,
  resolveByteRange,
} from "@/features/files/lib/range"

describe("requestedByteRange", () => {
  test("accepts a single byte range and ignores other values", () => {
    expect(requestedByteRange("bytes=0-1")).toBe("bytes=0-1")
    expect(requestedByteRange(" bytes=500- ")).toBe("bytes=500-")
    expect(requestedByteRange("bytes=-500")).toBe("bytes=-500")
    expect(requestedByteRange(null)).toBeNull()
    expect(requestedByteRange("")).toBeNull()
    expect(requestedByteRange("bytes=0-1,4-5")).toBeNull()
    expect(requestedByteRange("items=0-1")).toBeNull()
  })
})

describe("resolveByteRange", () => {
  test("resolves closed, open, and suffix ranges", () => {
    expect(resolveByteRange("bytes=0-1", 12)).toEqual({ start: 0, end: 1 })
    expect(resolveByteRange("bytes=0-", 12)).toEqual({ start: 0, end: 11 })
    expect(resolveByteRange("bytes=5-", 12)).toEqual({ start: 5, end: 11 })
    expect(resolveByteRange("bytes=-4", 12)).toEqual({ start: 8, end: 11 })
    expect(resolveByteRange("bytes=8-40", 12)).toEqual({ start: 8, end: 11 })
  })

  test("rejects ranges that start past the end of the file", () => {
    expect(resolveByteRange("bytes=12-13", 12)).toBeNull()
    expect(resolveByteRange("bytes=4-2", 12)).toBeNull()
    expect(resolveByteRange("bytes=0-1", 0)).toBeNull()
  })
})

describe("normalizeContentRange", () => {
  test("adds the bytes unit when the bucket omits it", () => {
    expect(normalizeContentRange("*/12")).toBe("bytes */12")
    expect(normalizeContentRange("bytes 0-1/12")).toBe("bytes 0-1/12")
  })
})
