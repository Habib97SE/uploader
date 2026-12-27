import { describe, expect, test } from "vitest"

import {
  MAX_SELECTED_FILES,
  parseSelectedFileNames,
} from "@/features/files/lib/selection"

describe("parseSelectedFileNames", () => {
  test("requires a non-empty list of unique names", () => {
    expect(parseSelectedFileNames(null)).toEqual({
      error: "Select at least one file",
    })
    expect(
      parseSelectedFileNames([
        "2024-06-15/1-holiday.jpg",
        "2024-06-15/1-holiday.jpg",
        "2024-06-16/1-clip.mp4",
      ])
    ).toEqual({
      fileNames: ["2024-06-15/1-holiday.jpg", "2024-06-16/1-clip.mp4"],
    })
  })

  test("rejects oversized batches with the given message", () => {
    expect(
      parseSelectedFileNames(
        Array.from({ length: MAX_SELECTED_FILES + 1 }, (_, index) => `f-${index}`),
        "Too many files"
      )
    ).toEqual({ error: "Too many files" })
  })
})
