import { afterEach, describe, expect, test, vi } from "vitest"

const listFiles = vi.fn()

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
}))

afterEach(() => {
  listFiles.mockReset()
  delete process.env.E2E_LISTING_FAILURE
  vi.restoreAllMocks()
})

describe("loadFiles", () => {
  test("returns files from the bucket listing", async () => {
    listFiles.mockResolvedValue([{ fileName: "holiday.jpg" }])
    const { loadFiles } = await import("@/features/files/lib/load-files")

    await expect(loadFiles()).resolves.toEqual({
      files: [{ fileName: "holiday.jpg" }],
    })
  })

  test("logs a listing failure unless the error suite asked for silence", async () => {
    listFiles.mockRejectedValue(new Error("Could not authorize with Backblaze B2"))
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const { loadFiles } = await import("@/features/files/lib/load-files")

    await expect(loadFiles()).resolves.toEqual({ error: "Could not load files" })
    expect(log).toHaveBeenCalledWith(
      "Could not load files: Could not authorize with Backblaze B2"
    )

    log.mockClear()
    process.env.E2E_LISTING_FAILURE = "1"
    await expect(loadFiles()).resolves.toEqual({ error: "Could not load files" })
    expect(log).not.toHaveBeenCalled()
  })
})
