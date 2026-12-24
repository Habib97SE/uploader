import { fireEvent, render, waitFor } from "@testing-library/react"
import { describe, expect, test } from "vitest"

import { FileThumb } from "@/features/files/components/file-thumb"
import type { StoredFile } from "@/features/upload/server/b2"

function file(overrides: Partial<StoredFile> = {}): StoredFile {
  return {
    fileId: "photo",
    fileName: "2024-06-15/1-holiday.jpg",
    contentType: "image/jpeg",
    contentLength: 100,
    uploadedAt: 1,
    takenAt: 1,
    ...overrides,
  }
}

describe("FileThumb", () => {
  test("renders a preview image for photos", () => {
    const { container } = render(<FileThumb file={file()} />)

    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "/api/files/preview?fileName=2024-06-15%2F1-holiday.jpg"
    )
  })

  test("falls back to an icon when the preview fails", async () => {
    const { container } = render(<FileThumb file={file()} />)
    fireEvent.error(container.querySelector("img")!)

    await waitFor(() => {
      expect(container.querySelector("img")).not.toBeInTheDocument()
    })
  })

  test("uses an icon for videos", () => {
    const { container } = render(
      <FileThumb
        file={file({
          fileName: "clip.mp4",
          contentType: "video/mp4",
        })}
      />
    )

    expect(container.querySelector("img")).not.toBeInTheDocument()
    expect(container.querySelector("svg")).toBeTruthy()
  })
})
