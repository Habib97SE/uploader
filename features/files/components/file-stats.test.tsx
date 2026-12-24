import { render, screen } from "@testing-library/react"
import { describe, expect, test } from "vitest"

import { FileStats } from "@/features/files/components/file-stats"
import type { StoredFile } from "@/features/upload/server/b2"

function file(overrides: Partial<StoredFile> = {}): StoredFile {
  return {
    fileId: "id",
    fileName: "2024-06-15/1-holiday.jpg",
    contentType: "image/jpeg",
    contentLength: 2048,
    uploadedAt: 1,
    takenAt: 1,
    ...overrides,
  }
}

describe("FileStats", () => {
  test("renders empty library totals", () => {
    render(<FileStats files={[]} />)

    expect(screen.getByText("Files")).toBeInTheDocument()
    expect(screen.getAllByText("0")).toHaveLength(3)
    expect(screen.getByText("0 B")).toBeInTheDocument()
    expect(screen.getByText("images")).toBeInTheDocument()
    expect(screen.getByText("clips")).toBeInTheDocument()
  })

  test("uses singular labels for one photo and one video", () => {
    render(
      <FileStats
        files={[
          file({ contentLength: 1024 }),
          file({
            fileId: "video",
            fileName: "clip.mp4",
            contentType: "video/mp4",
            contentLength: 1024,
          }),
        ]}
      />
    )

    expect(screen.getByText("2")).toBeInTheDocument()
    expect(screen.getAllByText("1")).toHaveLength(2)
    expect(screen.getByText("image")).toBeInTheDocument()
    expect(screen.getByText("clip")).toBeInTheDocument()
    expect(screen.getByText("2.0 KB")).toBeInTheDocument()
  })
})
