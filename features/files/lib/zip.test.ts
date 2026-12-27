import { describe, expect, test } from "vitest"

import { uniqueZipEntryNames } from "@/features/files/lib/zip"

describe("uniqueZipEntryNames", () => {
  test("uses display names and suffixes collisions", () => {
    expect(
      uniqueZipEntryNames([
        "2024-06-15/1-holiday.jpg",
        "2024-06-16/2-holiday.jpg",
        "2024-06-17/3-holiday.jpg",
        "2024-06-18/4-clip.mp4",
      ])
    ).toEqual(["holiday.jpg", "holiday (2).jpg", "holiday (3).jpg", "clip.mp4"])
  })
})
