import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import type { StoredFile } from "@/features/upload/server/b2"

const listB2Files = vi.fn()

vi.mock("@/features/upload/server", () => ({
  listB2Files: (...args: unknown[]) => listB2Files(...args),
}))

const photo: StoredFile = {
  fileId: "photo",
  fileName: "2024-07-04/1-holiday.jpg",
  contentType: "image/jpeg",
  contentLength: 2048,
  uploadedAt: new Date(2024, 6, 4, 12, 0, 0).getTime(),
  takenAt: new Date(2024, 6, 4, 9, 0, 0).getTime(),
}

beforeEach(() => {
  listB2Files.mockReset()
})

describe("DayBrowser", () => {
  test("rejects an invalid month-day", async () => {
    const { DayBrowser } = await import("@/features/files/components/day-browser")
    render(await DayBrowser({ monthDay: "02-30" }))

    expect(screen.getByText("Unknown day")).toBeInTheDocument()
    expect(listB2Files).not.toHaveBeenCalled()
  })

  test("shows files from the requested day", async () => {
    listB2Files.mockResolvedValue([
      photo,
      {
        ...photo,
        fileId: "other",
        takenAt: new Date(2024, 6, 5, 9, 0, 0).getTime(),
        fileName: "2024-07-05/1-other.jpg",
      },
    ])
    const { DayBrowser } = await import("@/features/files/components/day-browser")
    render(await DayBrowser({ monthDay: "07-04" }))

    expect(screen.getByText("July 4")).toBeInTheDocument()
    expect(screen.getByText("1 from this day across 1 year.")).toBeInTheDocument()
    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(screen.queryByText("other.jpg")).not.toBeInTheDocument()
  })

  test("shows an error when listing files fails", async () => {
    listB2Files.mockRejectedValue(new Error("bucket unavailable"))
    const { DayBrowser } = await import("@/features/files/components/day-browser")
    render(await DayBrowser({ monthDay: "07-04" }))

    expect(screen.getByText("Could not load files")).toBeInTheDocument()
    expect(screen.getByText("bucket unavailable")).toBeInTheDocument()
  })
})
