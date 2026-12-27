import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/files",
}))

import { FileList } from "@/features/files/components/file-list"
import type { StoredFile } from "@/features/files/lib/types"

function file(overrides: Partial<StoredFile> = {}): StoredFile {
  return {
    fileId: "photo",
    fileName: "2024-06-15/1718452800000-holiday.jpg",
    contentType: "image/jpeg",
    contentLength: 2048,
    uploadedAt: new Date(2024, 5, 16, 12, 0, 0).getTime(),
    takenAt: new Date(2024, 5, 15, 9, 30, 0).getTime(),
    ...overrides,
  }
}

describe("FileList", () => {
  test("shows an empty library state", () => {
    render(<FileList files={[]} />)
    expect(
      screen.getByText(
        "Nothing backed up yet. Upload photos or videos to see them here."
      )
    ).toBeInTheDocument()
  })

  test("groups files by month and opens the gallery preview", () => {
    render(<FileList files={[file()]} />)

    expect(screen.getByText("June 2024")).toBeInTheDocument()
    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open holiday.jpg" })).toHaveAttribute(
      "href",
      "/api/files/preview?fileName=2024-06-15%2F1718452800000-holiday.jpg"
    )
    expect(screen.getByRole("link", { name: "Open holiday.jpg" })).not.toHaveAttribute(
      "target"
    )
    expect(
      screen.getByRole("button", { name: "Actions for holiday.jpg" })
    ).toBeInTheDocument()
  })

  test("can group by year", () => {
    render(
      <FileList
        grouping="year"
        files={[
          file(),
          file({
            fileId: "older",
            takenAt: new Date(2023, 0, 2, 8, 0, 0).getTime(),
          }),
        ]}
      />
    )

    expect(screen.getByRole("heading", { name: "2024" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "2023" })).toBeInTheDocument()
  })

  test("renders a grid of thumbnails with the same preview links", () => {
    render(<FileList view="grid" files={[file()]} />)

    expect(screen.getByText("June 2024")).toBeInTheDocument()
    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open holiday.jpg" })).toHaveAttribute(
      "href",
      "/api/files/preview?fileName=2024-06-15%2F1718452800000-holiday.jpg"
    )
    expect(
      screen.getByRole("button", { name: "Actions for holiday.jpg" })
    ).toBeInTheDocument()
    expect(
      screen.queryByText("2024-06-15/1718452800000-holiday.jpg")
    ).not.toBeInTheDocument()
  })
})
