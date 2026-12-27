import { fireEvent, render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"

import { FileThumb } from "@/features/files/components/file-thumb"
import type { StoredFile } from "@/features/files/lib/types"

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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("FileThumb", () => {
  test("renders a thumbnail image for photos", async () => {
    const { container } = render(<FileThumb file={file()} />)

    await waitFor(() => {
      expect(container.querySelector("img")).toHaveAttribute(
        "src",
        "/api/files/thumb?fileName=2024-06-15%2F1-holiday.jpg"
      )
    })
  })

  test("falls back to an icon when the thumbnail fails", async () => {
    const { container } = render(<FileThumb file={file()} />)

    await waitFor(() => {
      expect(container.querySelector("img")).toBeInTheDocument()
    })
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

  test("waits until the tile is near the viewport", async () => {
    let notify: IntersectionObserverCallback | undefined

    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          notify = callback
        }
        observe() {}
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return []
        }
        root = null
        rootMargin = ""
        thresholds = []
      }
    )

    const { container } = render(<FileThumb file={file()} />)

    expect(container.querySelector("img")).not.toBeInTheDocument()

    notify?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver
    )

    await waitFor(() => {
      expect(container.querySelector("img")).toHaveAttribute(
        "src",
        "/api/files/thumb?fileName=2024-06-15%2F1-holiday.jpg"
      )
    })
  })
})
