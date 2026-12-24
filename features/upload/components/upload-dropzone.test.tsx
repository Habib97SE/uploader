import { createRef } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

import { UploadDropzone } from "@/features/upload/components/upload-dropzone"

function photo() {
  return new File(["photo"], "holiday.jpg", { type: "image/jpeg" })
}

describe("UploadDropzone", () => {
  test("passes chosen files to the parent and shows a notice", () => {
    const onFiles = vi.fn()
    const inputRef = createRef<HTMLInputElement>()
    render(
      <UploadDropzone
        inputRef={inputRef}
        onFiles={onFiles}
        notice="notes.txt is not a photo or video."
      />
    )

    const input = document.querySelector("input[type=file]") as HTMLInputElement
    fireEvent.change(input, { target: { files: [photo()] } })

    expect(onFiles).toHaveBeenCalled()
    expect(screen.getByRole("status")).toHaveTextContent(
      "notes.txt is not a photo or video."
    )
  })

  test("accepts dropped files and ignores an empty drop", () => {
    const onFiles = vi.fn()
    render(
      <UploadDropzone
        inputRef={createRef<HTMLInputElement>()}
        onFiles={onFiles}
        notice={null}
      />
    )

    const dropTarget = screen.getByText("Drop photos and videos here")
      .closest("label") as HTMLLabelElement

    fireEvent.dragEnter(dropTarget)
    expect(screen.getAllByText("Drop to upload").length).toBeGreaterThan(0)

    fireEvent.drop(dropTarget, {
      dataTransfer: { files: [photo()] },
    })
    expect(onFiles).toHaveBeenCalledTimes(1)

    fireEvent.drop(dropTarget, {
      dataTransfer: { files: [] },
    })
    expect(onFiles).toHaveBeenCalledTimes(1)
  })

  test("opens the file picker from the choose button", () => {
    const inputRef = createRef<HTMLInputElement>()
    render(
      <UploadDropzone inputRef={inputRef} onFiles={vi.fn()} notice={null} />
    )

    const click = vi.fn()
    if (inputRef.current) inputRef.current.click = click

    fireEvent.click(screen.getByRole("button", { name: "Choose photos & videos" }))
    expect(click).toHaveBeenCalled()
  })
})
