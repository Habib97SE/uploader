import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"

import { uploadWithProgress } from "@/features/upload/lib/client"
import { useUploadQueue } from "@/features/upload/hooks/use-upload-queue"

vi.mock("@/features/upload/lib/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/upload/lib/client")
  >()
  return {
    ...actual,
    uploadWithProgress: vi.fn(),
  }
})

const uploadMock = vi.mocked(uploadWithProgress)

function photo(name: string) {
  return new File(["photo"], name, { type: "image/jpeg" })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

afterEach(() => {
  uploadMock.mockReset()
})

describe("useUploadQueue", () => {
  test("uploads at most five files at a time", async () => {
    const gates = Array.from({ length: 7 }, () =>
      deferred<{ fileName: string }>()
    )
    let started = 0
    let active = 0
    let maxActive = 0

    uploadMock.mockImplementation(async (file) => {
      const index = started
      started += 1
      active += 1
      maxActive = Math.max(maxActive, active)
      const result = await gates[index]!.promise
      active -= 1
      return result ?? { fileName: file.name }
    })

    const { result } = renderHook(() => useUploadQueue())

    act(() => {
      result.current.enqueueFiles(
        Array.from({ length: 7 }, (_, index) => photo(`photo-${index}.jpg`))
      )
    })

    await waitFor(() => {
      expect(started).toBe(5)
    })
    expect(maxActive).toBe(5)
    expect(result.current.items.filter((item) => item.status === "uploading")).toHaveLength(
      5
    )
    expect(result.current.items.filter((item) => item.status === "queued")).toHaveLength(
      2
    )

    await act(async () => {
      gates[0]?.resolve({ fileName: "stored-0.jpg" })
    })

    await waitFor(() => {
      expect(started).toBe(6)
    })
    expect(maxActive).toBe(5)

    await act(async () => {
      for (const [index, gate] of gates.entries()) {
        gate.resolve({ fileName: `stored-${index}.jpg` })
      }
    })

    await waitFor(() => {
      expect(result.current.items.every((item) => item.status === "done")).toBe(
        true
      )
    })
  })

  test("skips non-media files and reports a notice", async () => {
    uploadMock.mockResolvedValue({ fileName: "stored.jpg" })
    const { result } = renderHook(() => useUploadQueue())

    act(() => {
      result.current.enqueueFiles([
        photo("holiday.jpg"),
        new File(["notes"], "notes.txt", { type: "text/plain" }),
      ])
    })

    expect(result.current.notice).toBe("notes.txt is not a photo or video.")
    await waitFor(() => {
      expect(result.current.items).toHaveLength(1)
      expect(result.current.items[0]?.status).toBe("done")
    })
  })

  test("records upload errors and can retry the failed item", async () => {
    uploadMock
      .mockRejectedValueOnce(new Error("Network error while uploading"))
      .mockResolvedValueOnce({ fileName: "stored.jpg" })

    const { result } = renderHook(() => useUploadQueue())

    act(() => {
      result.current.enqueueFiles([photo("holiday.jpg")])
    })

    await waitFor(() => {
      expect(result.current.items[0]?.status).toBe("error")
    })
    expect(result.current.items[0]?.error).toBe("Network error while uploading")

    const id = result.current.items[0]!.id
    act(() => {
      result.current.retryItem(id)
    })

    await waitFor(() => {
      expect(result.current.items[0]?.status).toBe("done")
    })
    expect(result.current.items[0]?.storedName).toBe("stored.jpg")
  })

  test("does not remove an item while it is uploading", async () => {
    const gate = deferred<{ fileName: string }>()
    uploadMock.mockImplementation(() => gate.promise)
    const { result } = renderHook(() => useUploadQueue())

    act(() => {
      result.current.enqueueFiles([photo("holiday.jpg")])
    })

    await waitFor(() => {
      expect(result.current.items[0]?.status).toBe("uploading")
    })

    const id = result.current.items[0]!.id
    act(() => {
      result.current.removeItem(id)
    })
    expect(result.current.items).toHaveLength(1)

    await act(async () => {
      gate.resolve({ fileName: "stored.jpg" })
    })
    await waitFor(() => {
      expect(result.current.items[0]?.status).toBe("done")
    })

    act(() => {
      result.current.clearFinished()
    })
    expect(result.current.items).toHaveLength(0)
  })

  test("uses a plural notice when several files are rejected", () => {
    const { result } = renderHook(() => useUploadQueue())

    act(() => {
      result.current.enqueueFiles([
        new File(["a"], "a.txt", { type: "text/plain" }),
        new File(["b"], "b.pdf", { type: "application/pdf" }),
      ])
    })

    expect(result.current.items).toHaveLength(0)
    expect(result.current.notice).toBe(
      "2 files were skipped because they are not photos or videos."
    )
  })
})
