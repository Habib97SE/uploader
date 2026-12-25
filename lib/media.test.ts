import { describe, expect, test } from "vitest"

import { isImageMedia, isMedia, isVideoMedia } from "@/lib/media"

describe("media detection", () => {
  test("detects photos and videos by MIME type or extension", () => {
    expect(isImageMedia("holiday.jpg", "image/jpeg")).toBe(true)
    expect(isImageMedia("scan.HEIC", "b2/x-auto")).toBe(true)
    expect(isVideoMedia("clip.mp4", "video/mp4")).toBe(true)
    expect(isVideoMedia("clip.MOV", "")).toBe(true)
    expect(isMedia("notes.pdf", "application/pdf")).toBe(false)
    expect(isMedia("holiday.jpg", "")).toBe(true)
  })
})
