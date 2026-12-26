import { describe, expect, test } from "vitest"

import {
  MAX_DELETE_FILES,
  parseDeleteFileNames,
} from "@/features/files/lib/delete"

describe("parseDeleteFileNames", () => {
  test("requires a non-empty list of unique names", () => {
    expect(parseDeleteFileNames(null)).toEqual({
      error: "Select at least one file",
    })
    expect(parseDeleteFileNames([])).toEqual({
      error: "Select at least one file",
    })
    expect(
      parseDeleteFileNames([
        "2024-06-15/1-holiday.jpg",
        "2024-06-15/1-holiday.jpg",
        "2024-06-16/1-clip.mp4",
      ])
    ).toEqual({
      fileNames: ["2024-06-15/1-holiday.jpg", "2024-06-16/1-clip.mp4"],
    })
  })

  test("rejects non-strings and oversized batches", () => {
    expect(parseDeleteFileNames([1])).toEqual({ error: "Missing file name" })
    expect(
      parseDeleteFileNames(
        Array.from({ length: MAX_DELETE_FILES + 1 }, (_, index) => `f-${index}`)
      )
    ).toEqual({
      error: `Delete at most ${MAX_DELETE_FILES} files at a time`,
    })
  })
})
