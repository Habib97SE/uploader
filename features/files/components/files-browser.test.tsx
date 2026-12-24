import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import type { StoredFile } from "@/features/upload/server/b2"

const listB2Files = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("@/features/upload/server", () => ({
  listB2Files: (...args: unknown[]) => listB2Files(...args),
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
  listB2Files.mockReset()
})

describe("FilesBrowser", () => {
  test("renders stats and files after a successful load", async () => {
    listB2Files.mockResolvedValue([photo])
    const { FilesBrowser } = await import(
      "@/features/files/components/files-browser"
    )

    render(await FilesBrowser())

    expect(screen.getByText("Backed up files")).toBeInTheDocument()
    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(screen.getByText("Files")).toBeInTheDocument()
  })

  test("shows an error when listing files fails", async () => {
    listB2Files.mockRejectedValue(new Error("Could not list files in Backblaze B2"))
    const { FilesBrowser } = await import(
      "@/features/files/components/files-browser"
    )

    render(await FilesBrowser())

    expect(screen.getByText("Could not load files")).toBeInTheDocument()
    expect(
      screen.getByText("Could not list files in Backblaze B2")
    ).toBeInTheDocument()
  })
})
