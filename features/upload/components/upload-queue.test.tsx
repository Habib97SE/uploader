import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { UploadQueue } from "@/features/upload/components/upload-queue"
import type { UploadItem } from "@/features/upload/lib/types"

function item(overrides: Partial<UploadItem> = {}): UploadItem {
  return {
    id: "item-1",
    file: new File(["photo"], "holiday.jpg", { type: "image/jpeg" }),
    status: "done",
    progress: 100,
    storedName: "2024-06-15/1-holiday.jpg",
    ...overrides,
  }
}

beforeEach(() => {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:preview"),
    revokeObjectURL: vi.fn(),
  })
})

describe("UploadQueue", () => {
  test("shows an empty session state", () => {
    render(
      <UploadQueue
        items={[]}
        onRetry={vi.fn()}
        onRemove={vi.fn()}
        onClearFinished={vi.fn()}
      />
    )

    expect(
      screen.getByText("Backed up photos and videos will show up here.")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Nothing backed up yet. Choose photos or videos to start.")
    ).toBeInTheDocument()
  })

  test("summarizes saved, active, and failed items", () => {
    render(
      <UploadQueue
        items={[
          item({ id: "done" }),
          item({
            id: "queued",
            status: "queued",
            progress: 0,
            storedName: undefined,
            file: new File(["b"], "queued.jpg", { type: "image/jpeg" }),
          }),
          item({
            id: "failed",
            status: "error",
            error: "Upload failed",
            storedName: undefined,
            file: new File(["c"], "failed.jpg", { type: "image/jpeg" }),
          }),
        ]}
        onRetry={vi.fn()}
        onRemove={vi.fn()}
        onClearFinished={vi.fn()}
      />
    )

    expect(
      screen.getByText("1 saved, 1 in progress, 1 failed")
    ).toBeInTheDocument()
    expect(screen.getByText("3")).toBeInTheDocument()
  })

  test("clears finished uploads", () => {
    const onClearFinished = vi.fn()
    render(
      <UploadQueue
        items={[item()]}
        onRetry={vi.fn()}
        onRemove={vi.fn()}
        onClearFinished={onClearFinished}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Clear saved" }))
    expect(onClearFinished).toHaveBeenCalled()
  })
})
