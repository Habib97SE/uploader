import { fireEvent, render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { UploadThumbnail } from "@/features/upload/components/upload-thumbnail"

beforeEach(() => {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:preview"),
    revokeObjectURL: vi.fn(),
  })
})

describe("UploadThumbnail", () => {
  test("previews an image from an object URL", async () => {
    const { container } = render(
      <UploadThumbnail
        file={new File(["photo"], "holiday.jpg", { type: "image/jpeg" })}
      />
    )

    await waitFor(() => {
      expect(container.querySelector("img")).toHaveAttribute(
        "src",
        "blob:preview"
      )
    })
  })

  test("falls back to an icon when the preview fails", async () => {
    const { container } = render(
      <UploadThumbnail
        file={new File(["photo"], "holiday.jpg", { type: "image/jpeg" })}
      />
    )

    await waitFor(() => {
      expect(container.querySelector("img")).toBeTruthy()
    })
    fireEvent.error(container.querySelector("img")!)

    await waitFor(() => {
      expect(container.querySelector("img")).not.toBeInTheDocument()
    })
  })

  test("renders a video preview for clips", async () => {
    const { container } = render(
      <UploadThumbnail
        file={new File(["video"], "clip.mp4", { type: "video/mp4" })}
      />
    )

    await waitFor(() => {
      expect(container.querySelector("video")).toHaveAttribute(
        "src",
        "blob:preview"
      )
    })
  })
})
