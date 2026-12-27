/** @vitest-environment node */
import { describe, expect, test } from "vitest"

import {
  attachmentDisposition,
  bulkDownloadUrl,
  downloadFileName,
  downloadUrl,
  parseDownloadFileNames,
} from "@/features/files/lib/download"

describe("downloadUrl", () => {
  test("builds an encoded download URL", () => {
    expect(downloadUrl("2024-06-15/holiday photo.jpg")).toBe(
      "/api/files/download?fileName=2024-06-15%2Fholiday%20photo.jpg"
    )
  })

  test("builds a zip URL when several files are selected", () => {
    expect(bulkDownloadUrl(["2024-06-15/1-holiday.jpg"])).toBe(
      "/api/files/download?fileName=2024-06-15%2F1-holiday.jpg"
    )
    expect(
      bulkDownloadUrl([
        "2024-06-15/1-holiday.jpg",
        "2024-06-16/1-clip.mp4",
      ])
    ).toBe(
      "/api/files/download?fileName=2024-06-15%2F1-holiday.jpg&fileName=2024-06-16%2F1-clip.mp4"
    )
    expect(downloadFileName(["2024-06-15/1-holiday.jpg"])).toBe("holiday.jpg")
    expect(
      downloadFileName(["2024-06-15/1-holiday.jpg", "2024-06-16/1-clip.mp4"])
    ).toBe("gallery-backup.zip")
  })
})

describe("parseDownloadFileNames", () => {
  test("requires at least one safe-looking name", () => {
    expect(parseDownloadFileNames([])).toEqual({
      error: "Select at least one file",
    })
    expect(
      parseDownloadFileNames([
        "2024-06-15/1-holiday.jpg",
        "2024-06-16/1-clip.mp4",
      ])
    ).toEqual({
      fileNames: ["2024-06-15/1-holiday.jpg", "2024-06-16/1-clip.mp4"],
    })
  })
})

describe("attachmentDisposition", () => {
  test("uses the display name as the download filename", () => {
    expect(
      attachmentDisposition("2024-06-15/1718452800000-holiday.jpg")
    ).toBe(
      'attachment; filename="holiday.jpg"; filename*=UTF-8\'\'holiday.jpg'
    )
  })

  test("strips quotes and encodes non-ascii names", () => {
    expect(attachmentDisposition('2024-06-15/1-say "hi".jpg')).toBe(
      'attachment; filename="say _hi_.jpg"; filename*=UTF-8\'\'say%20%22hi%22.jpg'
    )
    expect(attachmentDisposition("2024-06-15/1-café.jpg")).toContain(
      "filename*=UTF-8''caf%C3%A9.jpg"
    )
  })
})
