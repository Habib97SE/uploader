import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import type { StoredFile } from "@/features/files/lib/types"

const listFiles = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/files",
}))

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
}))

vi.mock("@/features/collections/server", () => ({
  listCollections: async () => [],
}))

const photo: StoredFile = {
  fileId: "photo",
  fileName: "2024-06-15/1-holiday.jpg",
  contentType: "image/jpeg",
  contentLength: 2048,
  uploadedAt: new Date(2024, 5, 15, 12, 0, 0).getTime(),
  takenAt: new Date(2024, 5, 15, 9, 0, 0).getTime(),
}

beforeEach(() => {
  listFiles.mockReset()
})

describe("FilesBrowser", () => {
  test("renders stats and files after a successful load", async () => {
    listFiles.mockResolvedValue([photo])
    const { FilesBrowser } = await import(
      "@/features/files/components/files-browser"
    )

    render(await FilesBrowser())

    expect(screen.getByText("Backed up files")).toBeInTheDocument()
    expect(screen.getByText("Collections")).toBeInTheDocument()
    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(screen.getByText("Files")).toBeInTheDocument()
    expect(screen.getByRole("search")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    expect(screen.getByRole("button", { name: "Grid view" })).toBeInTheDocument()
    expect(
      screen.getByRole("checkbox", { name: "Select holiday.jpg" })
    ).toBeInTheDocument()
  })

  test("renders the grid view from the URL", async () => {
    listFiles.mockResolvedValue([photo])
    const { FilesBrowser } = await import(
      "@/features/files/components/files-browser"
    )

    render(
      await FilesBrowser({
        searchParams: Promise.resolve({ view: "grid" }),
      })
    )

    expect(screen.getByRole("button", { name: "Grid view" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(
      screen.queryByText("2024-06-15/1-holiday.jpg")
    ).not.toBeInTheDocument()
  })

  test("filters the gallery by name", async () => {
    listFiles.mockResolvedValue([
      photo,
      {
        ...photo,
        fileId: "today",
        fileName: "2026-12-26/1-today.jpg",
      },
    ])
    const { FilesBrowser } = await import(
      "@/features/files/components/files-browser"
    )

    render(
      await FilesBrowser({
        searchParams: Promise.resolve({ q: "holiday" }),
      })
    )

    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(screen.queryByText("today.jpg")).not.toBeInTheDocument()
    expect(
      screen.getByText("Showing 1 of 2 photos and videos.")
    ).toBeInTheDocument()
  })

  test("shows an error when listing files fails", async () => {
    listFiles.mockRejectedValue(new Error("Could not list files in Backblaze B2"))
    const { FilesBrowser } = await import(
      "@/features/files/components/files-browser"
    )

    render(await FilesBrowser())

    expect(screen.getAllByText("Could not load files").length).toBeGreaterThan(0)
  })
})
