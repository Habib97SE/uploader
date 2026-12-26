/** @vitest-environment node */
import { describe, expect, test } from "vitest"

import type { StoredFile } from "@/features/files/lib/types"
import {
  describeFilteredFiles,
  fileFiltersHref,
  filterFiles,
  isFileFilterActive,
  matchesFileName,
  parseFileFilters,
  parseFileView,
} from "@/features/files/lib/filter"

function file(overrides: Partial<StoredFile> = {}): StoredFile {
  return {
    fileId: "id",
    fileName: "2024-06-15/1718452800000-holiday.jpg",
    contentType: "image/jpeg",
    contentLength: 100,
    uploadedAt: new Date(2024, 5, 16, 12, 0, 0).getTime(),
    takenAt: new Date(2024, 5, 15, 9, 30, 0).getTime(),
    ...overrides,
  }
}

describe("parseFileFilters", () => {
  test("reads name, type, and year from search params", () => {
    expect(
      parseFileFilters({ q: "  Holiday  ", type: "photo", year: "2024" })
    ).toEqual({ query: "Holiday", type: "photo", year: "2024" })
  })

  test("ignores unknown type and year values", () => {
    expect(parseFileFilters({ type: "gif", year: "June" })).toEqual({
      query: "",
      type: "all",
      year: "all",
    })
  })

  test("uses the first value when a param is repeated", () => {
    expect(parseFileFilters({ q: ["clip", "other"] }).query).toBe("clip")
  })
})

describe("parseFileView", () => {
  test("reads the grid view from search params", () => {
    expect(parseFileView({ view: "grid" })).toBe("grid")
  })

  test("defaults to the list view", () => {
    expect(parseFileView()).toBe("list")
    expect(parseFileView({ view: "list" })).toBe("list")
    expect(parseFileView({ view: "cards" })).toBe("list")
  })
})

describe("filterFiles", () => {
  const photo = file()
  const video = file({
    fileId: "clip",
    fileName: "2023-01-02/1-beach.mp4",
    contentType: "video/mp4",
    takenAt: new Date(2023, 0, 2, 8, 0, 0).getTime(),
  })
  const files = [photo, video]

  test("filters by display name", () => {
    expect(
      filterFiles(files, { query: "HOLIDAY", type: "all", year: "all" }).map(
        (item) => item.fileId
      )
    ).toEqual(["id"])
    expect(matchesFileName(photo, "1718452800000")).toBe(true)
  })

  test("filters by type and capture year", () => {
    expect(
      filterFiles(files, { query: "", type: "video", year: "all" })
    ).toEqual([video])
    expect(
      filterFiles(files, { query: "", type: "all", year: "2024" })
    ).toEqual([photo])
  })

  test("combines name, type, and year", () => {
    expect(
      filterFiles(files, { query: "beach", type: "photo", year: "2023" })
    ).toEqual([])
    expect(
      filterFiles(files, { query: "beach", type: "video", year: "2023" })
    ).toEqual([video])
  })
})

describe("fileFiltersHref", () => {
  test("omits default filters from the URL", () => {
    expect(
      fileFiltersHref("/files", { query: "", type: "all", year: "all" })
    ).toBe("/files")
  })

  test("writes active filters as query params", () => {
    expect(
      fileFiltersHref("/files", {
        query: "holiday",
        type: "photo",
        year: "2024",
      })
    ).toBe("/files?q=holiday&type=photo&year=2024")
  })

  test("keeps the grid view in the URL", () => {
    expect(
      fileFiltersHref("/files", { query: "", type: "all", year: "all" }, "grid")
    ).toBe("/files?view=grid")
    expect(
      fileFiltersHref(
        "/files",
        { query: "holiday", type: "photo", year: "2024" },
        "grid"
      )
    ).toBe("/files?q=holiday&type=photo&year=2024&view=grid")
  })
})

describe("describeFilteredFiles", () => {
  test("keeps the idle description when no filters are active", () => {
    expect(
      describeFilteredFiles(2, 2, { query: "", type: "all", year: "all" }, "Grouped")
    ).toBe("Grouped")
    expect(isFileFilterActive({ query: "", type: "all", year: "all" })).toBe(
      false
    )
  })

  test("describes a filtered subset", () => {
    expect(
      describeFilteredFiles(
        1,
        4,
        { query: "holiday", type: "all", year: "all" },
        "Grouped"
      )
    ).toBe("Showing 1 of 4 photos and videos.")
  })
})
