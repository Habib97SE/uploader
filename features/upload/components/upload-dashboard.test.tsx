import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { UploadDashboard } from "@/features/upload/components/upload-dashboard"

const enqueueFiles = vi.fn()
const retryItem = vi.fn()
const removeItem = vi.fn()
const clearFinished = vi.fn()
const useUploadQueue = vi.fn()

vi.mock("@/features/upload/hooks/use-upload-queue", () => ({
  useUploadQueue: () => useUploadQueue(),
}))

beforeEach(() => {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:preview"),
    revokeObjectURL: vi.fn(),
  })
  enqueueFiles.mockReset()
  retryItem.mockReset()
  removeItem.mockReset()
  clearFinished.mockReset()
  useUploadQueue.mockReturnValue({
    items: [],
    notice: null,
    enqueueFiles,
    retryItem,
    removeItem,
    clearFinished,
  })
})

describe("UploadDashboard", () => {
  test("enqueues pasted files", () => {
    render(<UploadDashboard />)
    const file = new File(["photo"], "paste.jpg", { type: "image/jpeg" })

    fireEvent.paste(window, {
      clipboardData: { files: [file] },
    })

    expect(enqueueFiles).toHaveBeenCalledWith([file])
  })

  test("ignores paste events with no files", () => {
    render(<UploadDashboard />)

    fireEvent.paste(window, {
      clipboardData: { files: [] },
    })

    expect(enqueueFiles).not.toHaveBeenCalled()
  })

  test("requests a screen wake lock while uploads are busy", async () => {
    const request = vi.fn().mockResolvedValue({ release: vi.fn() })
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: { request },
    })
    useUploadQueue.mockReturnValue({
      items: [
        {
          id: "item-1",
          file: new File(["photo"], "holiday.jpg", { type: "image/jpeg" }),
          status: "uploading",
          progress: 40,
        },
      ],
      notice: null,
      enqueueFiles,
      retryItem,
      removeItem,
      clearFinished,
    })

    render(<UploadDashboard />)

    await vi.waitFor(() => {
      expect(request).toHaveBeenCalledWith("screen")
    })
  })

  test("shows the dropzone notice from the queue", () => {
    useUploadQueue.mockReturnValue({
      items: [],
      notice: "notes.txt is not a photo or video.",
      enqueueFiles,
      retryItem,
      removeItem,
      clearFinished,
    })

    render(<UploadDashboard />)
    expect(screen.getByRole("status")).toHaveTextContent(
      "notes.txt is not a photo or video."
    )
  })
})
