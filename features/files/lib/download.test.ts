/** @vitest-environment node */
import { describe, expect, test } from "vitest"

import {
  attachmentDisposition,
  downloadUrl,
} from "@/features/files/lib/download"

describe("downloadUrl", () => {
  test("builds an encoded download URL", () => {
    expect(downloadUrl("2024-06-15/holiday photo.jpg")).toBe(
      "/api/files/download?fileName=2024-06-15%2Fholiday%20photo.jpg"
    )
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
