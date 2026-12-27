/** @vitest-environment node */
import { describe, expect, test } from "vitest"

import type { StoredFile } from "@/features/files/lib/types"
import {
  displayFileName,
  fileDateKey,
  fileMonthKey,
  fileTimestamp,
  fileYearKey,
  filesInDisplayOrder,
  filesOnMonthDay,
  formatDateHeading,
  formatFileMoment,
  formatMonthDayLabel,
  formatMonthHeading,
  formatMonthRailLabel,
  formatUploadedAt,
  groupFilesByDate,
  groupFilesByMonth,
  groupFilesByYear,
  isImageContent,
  isValidMonthDay,
  isVideoContent,
  listMonthKeys,
  listYearKeys,
  monthDayKey,
  previewUrl,
  summarizeFiles,
  thumbUrl,
} from "@/features/files/lib/display"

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

describe("displayFileName", () => {
  test("strips the object-key date folder and timestamp prefix", () => {
    expect(displayFileName("2024-06-15/1718452800000-holiday.jpg")).toBe(
      "holiday.jpg"
    )
  })

  test("keeps names that have no timestamp prefix", () => {
    expect(displayFileName("holiday.jpg")).toBe("holiday.jpg")
  })
})

describe("file timestamps and date keys", () => {
  test("prefers takenAt over uploadedAt", () => {
    const photo = file()
    expect(fileTimestamp(photo)).toBe(photo.takenAt)
    expect(fileDateKey(photo)).toBe("2024-06-15")
    expect(fileMonthKey(photo)).toBe("2024-06")
    expect(fileYearKey(photo)).toBe("2024")
  })

  test("falls back to uploadedAt when takenAt is missing", () => {
    const photo = file({ takenAt: 0 })
    expect(fileTimestamp(photo)).toBe(photo.uploadedAt)
    expect(fileDateKey(photo)).toBe("2024-06-16")
  })

  test("uses unknown buckets when both timestamps are missing", () => {
    const photo = file({ takenAt: 0, uploadedAt: 0 })
    expect(fileDateKey(photo)).toBe("Unknown date")
    expect(fileMonthKey(photo)).toBe("Unknown month")
    expect(fileYearKey(photo)).toBe("Unknown year")
  })
})

describe("on this day helpers", () => {
  test("formats today as MM-DD", () => {
    expect(monthDayKey(new Date(2024, 6, 4))).toBe("07-04")
  })

  test("validates real calendar days, including leap day", () => {
    expect(isValidMonthDay("02-29")).toBe(true)
    expect(isValidMonthDay("02-30")).toBe(false)
    expect(isValidMonthDay("13-01")).toBe(false)
    expect(isValidMonthDay("7-04")).toBe(false)
    expect(isValidMonthDay("July 4")).toBe(false)
  })

  test("selects files from the same month and day across years", () => {
    const files = [
      file({
        fileId: "a",
        takenAt: new Date(2019, 6, 4, 10, 0, 0).getTime(),
      }),
      file({
        fileId: "b",
        takenAt: new Date(2024, 6, 4, 18, 0, 0).getTime(),
      }),
      file({
        fileId: "c",
        takenAt: new Date(2024, 6, 5, 8, 0, 0).getTime(),
      }),
    ]

    expect(filesOnMonthDay(files, "07-04").map((item) => item.fileId)).toEqual([
      "a",
      "b",
    ])
  })
})

describe("formatting", () => {
  test("labels taken vs uploaded moments", () => {
    const taken = formatFileMoment(file())
    const uploaded = formatFileMoment(file({ takenAt: 0 }))

    expect(taken.startsWith("Taken ")).toBe(true)
    expect(uploaded.startsWith("Uploaded ")).toBe(true)
    expect(formatFileMoment(file({ takenAt: 0, uploadedAt: 0 }))).toBe(
      "Unknown time"
    )
    expect(formatUploadedAt(0)).toBe("Unknown time")
  })

  test("formats valid headings and echoes invalid keys", () => {
    expect(formatDateHeading("2024-06-15")).toMatch(/Jun/)
    expect(formatDateHeading("Unknown date")).toBe("Unknown date")
    expect(formatMonthHeading("2024-06")).toMatch(/June/)
    expect(formatMonthHeading("nope")).toBe("nope")
    expect(formatMonthRailLabel("2024-06")).toMatch(/Jun/)
    expect(formatMonthDayLabel("07-04")).toMatch(/July/)
    expect(formatMonthDayLabel("02-30")).toBe("02-30")
  })
})

describe("preview and media type", () => {
  test("builds an encoded preview URL", () => {
    expect(previewUrl("2024-06-15/holiday photo.jpg")).toBe(
      "/api/files/preview?fileName=2024-06-15%2Fholiday%20photo.jpg"
    )
  })

  test("builds an encoded thumbnail URL", () => {
    expect(thumbUrl("2024-06-15/holiday photo.jpg")).toBe(
      "/api/files/thumb?fileName=2024-06-15%2Fholiday%20photo.jpg"
    )
  })

  test("detects images and videos by MIME type or extension", () => {
    expect(isImageContent(file())).toBe(true)
    expect(
      isImageContent(file({ contentType: "b2/x-auto", fileName: "scan.HEIC" }))
    ).toBe(true)
    expect(
      isVideoContent(
        file({ contentType: "video/mp4", fileName: "clip.mp4" })
      )
    ).toBe(true)
    expect(
      isVideoContent(file({ contentType: "b2/x-auto", fileName: "clip.MOV" }))
    ).toBe(true)
    expect(
      isImageContent(
        file({ contentType: "application/pdf", fileName: "notes.pdf" })
      )
    ).toBe(false)
  })
})

describe("summarizeFiles", () => {
  test("counts photos, videos, and bytes", () => {
    expect(
      summarizeFiles([
        file({ contentLength: 10 }),
        file({
          contentType: "video/mp4",
          fileName: "clip.mp4",
          contentLength: 40,
        }),
        file({
          contentType: "application/pdf",
          fileName: "notes.pdf",
          contentLength: 5,
        }),
      ])
    ).toEqual({ files: 3, photos: 1, videos: 1, bytes: 55 })
  })

  test("returns zeros for an empty library", () => {
    expect(summarizeFiles([])).toEqual({
      files: 0,
      photos: 0,
      videos: 0,
      bytes: 0,
    })
  })
})

describe("grouping", () => {
  const older = file({
    fileId: "old",
    takenAt: new Date(2023, 0, 2, 8, 0, 0).getTime(),
  })
  const newer = file({
    fileId: "new",
    takenAt: new Date(2024, 5, 15, 9, 0, 0).getTime(),
  })
  const sameDay = file({
    fileId: "same",
    takenAt: new Date(2024, 5, 15, 21, 0, 0).getTime(),
  })

  test("groups by date, newest day first", () => {
    const groups = groupFilesByDate([older, newer, sameDay])
    expect(groups.map(([key]) => key)).toEqual(["2024-06-15", "2023-01-02"])
    expect(groups[0]?.[1].map((item) => item.fileId)).toEqual(["new", "same"])
  })

  test("nests days inside months and lists month keys newest first", () => {
    const months = groupFilesByMonth([older, newer, sameDay])
    expect(months.map((group) => group.monthKey)).toEqual([
      "2024-06",
      "2023-01",
    ])
    expect(months[0]?.days[0]?.[0]).toBe("2024-06-15")
    expect(listMonthKeys([older, newer])).toEqual(["2024-06", "2023-01"])
    expect(listYearKeys([older, newer])).toEqual(["2024", "2023"])
  })

  test("groups by year, newest first", () => {
    expect(groupFilesByYear([older, newer]).map(([key]) => key)).toEqual([
      "2024",
      "2023",
    ])
  })

  test("walks files in the same order the gallery shows them", () => {
    expect(
      filesInDisplayOrder([older, newer, sameDay]).map((item) => item.fileId)
    ).toEqual(["new", "same", "old"])
    expect(
      filesInDisplayOrder([older, newer], "year").map((item) => item.fileId)
    ).toEqual(["new", "old"])
    expect(
      filesInDisplayOrder([older, newer], "date").map((item) => item.fileId)
    ).toEqual(["new", "old"])
  })
})
