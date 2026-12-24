import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { UploadQueueItem } from "@/features/upload/components/upload-queue-item"
import type { UploadItem } from "@/features/upload/lib/types"

function item(overrides: Partial<UploadItem> = {}): UploadItem {
  return {
    id: "item-1",
    file: new File(["photo"], "holiday.jpg", { type: "image/jpeg" }),
    status: "queued",
    progress: 0,
    ...overrides,
  }
}

beforeEach(() => {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:preview"),
    revokeObjectURL: vi.fn(),
  })
})

describe("UploadQueueItem", () => {
  test("shows queued state and allows removal", () => {
    const onRemove = vi.fn()
    render(
      <UploadQueueItem item={item()} onRetry={vi.fn()} onRemove={onRemove} />
    )

    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(screen.getByText("Queued")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Remove holiday.jpg" }))
    expect(onRemove).toHaveBeenCalledWith("item-1")
  })

  test("hides remove while uploading", () => {
    render(
      <UploadQueueItem
        item={item({ status: "uploading", progress: 40 })}
        onRetry={vi.fn()}
        onRemove={vi.fn()}
      />
    )

    expect(screen.getByText("Uploading")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Remove holiday.jpg" })
    ).not.toBeInTheDocument()
  })

  test("shows a stored name when the upload is done", () => {
    render(
      <UploadQueueItem
        item={item({
          status: "done",
          progress: 100,
          storedName: "2024-06-15/1-holiday.jpg",
        })}
        onRetry={vi.fn()}
        onRemove={vi.fn()}
      />
    )

    expect(screen.getByText("Saved")).toBeInTheDocument()
    expect(screen.getByText("2024-06-15/1-holiday.jpg")).toBeInTheDocument()
  })

  test("retries a failed upload", () => {
    const onRetry = vi.fn()
    render(
      <UploadQueueItem
        item={item({
          status: "error",
          error: "Network error while uploading",
        })}
        onRetry={onRetry}
        onRemove={vi.fn()}
      />
    )

    expect(screen.getAllByText("Failed").length).toBeGreaterThan(0)
    expect(screen.getByText("Network error while uploading")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    expect(onRetry).toHaveBeenCalledWith("item-1")
  })
})
