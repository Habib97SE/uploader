import { fireEvent, render, screen } from "@testing-library/react"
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

const clip = file({
  fileId: "clip",
  fileName: "2024-06-16/1-clip.mp4",
  contentType: "video/mp4",
  takenAt: new Date(2024, 5, 16, 17, 0, 0).getTime(),
})

describe("FilesLightbox", () => {
  test("opens a photo in the gallery instead of leaving the page", () => {
    render(<FileList files={[file(), clip]} />)

    fireEvent.click(screen.getByRole("link", { name: "Open holiday.jpg" }))

    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "holiday.jpg" })).toHaveAttribute(
      "src",
      "/api/files/preview?fileName=2024-06-15%2F1718452800000-holiday.jpg"
    )
    expect(screen.getByText("2 of 2")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Next file" })).toBeDisabled()
  })

  test("moves with next, previous, keyboard, and swipe", () => {
    render(<FileList files={[file(), clip]} />)

    fireEvent.click(screen.getByRole("link", { name: "Open clip.mp4" }))
    expect(screen.getByText("1 of 2")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Next file" }))

    expect(
      screen.getByRole("heading", { name: "holiday.jpg" })
    ).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "holiday.jpg" })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: "ArrowLeft" })
    expect(screen.getByRole("heading", { name: "clip.mp4" })).toBeInTheDocument()
    expect(document.querySelector("video")).toHaveAttribute(
      "src",
      "/api/files/preview?fileName=2024-06-16%2F1-clip.mp4"
    )

    const stage = screen.getByRole("dialog").querySelector(".touch-pan-y")
    expect(stage).toBeTruthy()
    fireEvent.pointerDown(stage!, { clientX: 180, clientY: 80, button: 0 })
    fireEvent.pointerUp(stage!, { clientX: 70, clientY: 84, button: 0 })
    expect(
      screen.getByRole("heading", { name: "holiday.jpg" })
    ).toBeInTheDocument()

    fireEvent.pointerDown(stage!, { clientX: 70, clientY: 80, button: 0 })
    fireEvent.pointerUp(stage!, { clientX: 190, clientY: 82, button: 0 })
    expect(screen.getByRole("heading", { name: "clip.mp4" })).toBeInTheDocument()
  })

  test("closes from the close button", () => {
    render(<FileList files={[file()]} />)

    fireEvent.click(screen.getByRole("link", { name: "Open holiday.jpg" }))
    fireEvent.click(screen.getByRole("button", { name: "Close" }))

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  test("keeps a modified click on the preview URL", () => {
    render(<FileList files={[file()]} />)

    const link = screen.getByRole("link", { name: "Open holiday.jpg" })
    link.addEventListener("click", (event) => event.preventDefault())
    fireEvent.click(link, { metaKey: true })

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(link).toHaveAttribute(
      "href",
      "/api/files/preview?fileName=2024-06-15%2F1718452800000-holiday.jpg"
    )
  })
})
