import { describe, expect, test } from "vitest"

import {
  isImageMedia,
  isInlineSafeType,
  isMedia,
  isVideoMedia,
} from "@/lib/media"

describe("media detection", () => {
  test("detects photos and videos by MIME type or extension", () => {
    expect(isImageMedia("holiday.jpg", "image/jpeg")).toBe(true)
    expect(isImageMedia("scan.HEIC", "b2/x-auto")).toBe(true)
    expect(isVideoMedia("clip.mp4", "video/mp4")).toBe(true)
    expect(isVideoMedia("clip.MOV", "")).toBe(true)
    expect(isMedia("notes.pdf", "application/pdf")).toBe(false)
    expect(isMedia("holiday.jpg", "")).toBe(true)
  })

  test("rejects SVG and types that contradict a photo extension", () => {
    expect(isMedia("drawing.svg", "image/svg+xml")).toBe(false)
    expect(isMedia("drawing.svg", "")).toBe(false)
    expect(isMedia("holiday.jpg", "image/svg+xml")).toBe(false)
    expect(isMedia("holiday.jpg", "IMAGE/SVG+XML; charset=utf-8")).toBe(false)
    expect(isMedia("holiday.jpg", "text/html")).toBe(false)
  })

  test("only displays known photo and video types", () => {
    expect(isInlineSafeType("image/jpeg")).toBe(true)
    expect(isInlineSafeType("video/quicktime")).toBe(true)
    expect(isInlineSafeType("image/svg+xml")).toBe(false)
    expect(isInlineSafeType("")).toBe(false)
  })

  test("rejects PDF files", () => {
    expect(isMedia("notes.pdf", "application/pdf")).toBe(false)
  })
})
