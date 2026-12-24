import { afterEach, describe, expect, test, vi } from "vitest"

import { jpegWithDateTimeOriginal, jpegWithoutExif } from "@/test/exif-jpeg"
import { readFileTakenAt } from "@/features/upload/lib/taken-at"

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.resetModules()
})

describe("readFileTakenAt", () => {
  test("reads DateTimeOriginal from a photo", async () => {
    const bytes = jpegWithDateTimeOriginal("2019:07:04 15:16:17")
    const file = new File([bytes], "holiday.jpg", {
      type: "image/jpeg",
      lastModified: new Date(2024, 0, 2).getTime(),
    })

    await expect(readFileTakenAt(file)).resolves.toBe(
      new Date(2019, 6, 4, 15, 16, 17).getTime()
    )
  })

  test("falls back to lastModified when EXIF is missing", async () => {
    const lastModified = new Date(2022, 2, 3, 4, 5, 6).getTime()
    const file = new File([jpegWithoutExif()], "holiday.jpg", {
      type: "image/jpeg",
      lastModified,
    })

    await expect(readFileTakenAt(file)).resolves.toBe(lastModified)
  })

  test("falls back to lastModified when EXIF parsing throws", async () => {
    vi.resetModules()
    vi.doMock("exifr", () => ({
      parse: vi.fn(async () => {
        throw new Error("bad exif")
      }),
      default: {
        parse: vi.fn(async () => {
          throw new Error("bad exif")
        }),
      },
    }))

    const { readFileTakenAt: readWithMock } = await import(
      "@/features/upload/lib/taken-at"
    )
    const lastModified = new Date(2021, 4, 6, 7, 8, 9).getTime()
    const file = new File(["x"], "holiday.jpg", {
      type: "image/jpeg",
      lastModified,
    })

    await expect(readWithMock(file)).resolves.toBe(lastModified)
  })

  test("falls back to now when lastModified is implausible", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2024-06-15T12:00:00.000Z"))
    const file = new File([jpegWithoutExif()], "holiday.jpg", {
      type: "image/jpeg",
      lastModified: 0,
    })

    await expect(readFileTakenAt(file)).resolves.toBe(Date.now())
  })

  test("ignores EXIF dates before 1990 and uses lastModified", async () => {
    const lastModified = new Date(2020, 0, 2, 3, 4, 5).getTime()
    const file = new File(
      [jpegWithDateTimeOriginal("1989:12:31 23:59:59")],
      "old.jpg",
      { type: "image/jpeg", lastModified }
    )

    await expect(readFileTakenAt(file)).resolves.toBe(lastModified)
  })
})
