import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import type { StoredFile } from "@/features/files/lib/types"

const listB2Files = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/files/day/07-04",
}))

vi.mock("@/features/files/server", () => ({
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
    expect(screen.getByRole("search")).toBeInTheDocument()
  })

  test("filters day files by year", async () => {
    listB2Files.mockResolvedValue([
      photo,
      {
        ...photo,
        fileId: "older",
        fileName: "2023-07-04/1-older.jpg",
        takenAt: new Date(2023, 6, 4, 9, 0, 0).getTime(),
        uploadedAt: new Date(2023, 6, 4, 12, 0, 0).getTime(),
      },
    ])
    const { DayBrowser } = await import("@/features/files/components/day-browser")
    render(
      await DayBrowser({
        monthDay: "07-04",
        searchParams: Promise.resolve({ year: "2023" }),
      })
    )

    expect(screen.getByText("older.jpg")).toBeInTheDocument()
    expect(screen.queryByText("holiday.jpg")).not.toBeInTheDocument()
    expect(
      screen.getByText("Showing 1 of 2 photos and videos.")
    ).toBeInTheDocument()
  })

  test("shows an error when listing files fails", async () => {
    listB2Files.mockRejectedValue(new Error("bucket unavailable"))
    const { DayBrowser } = await import("@/features/files/components/day-browser")
    render(await DayBrowser({ monthDay: "07-04" }))

    expect(screen.getAllByText("Could not load files").length).toBeGreaterThan(0)
  })
})
