/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const getB2Auth = vi.fn()
const clearB2AuthCache = vi.fn()

vi.mock("@/features/upload/server/b2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/upload/server/b2")>()
  return {
    ...actual,
    getB2Auth: (...args: unknown[]) => getB2Auth(...args),
    clearB2AuthCache: (...args: unknown[]) => clearB2AuthCache(...args),
  }
})

const firstAuth = {
  authorizationToken: "token-1",
  apiUrl: "https://api.b2.example",
  downloadUrl: "https://f.b2.example",
  bucketId: "bucket-1",
  bucketName: "gallery",
}

const secondAuth = {
  ...firstAuth,
  authorizationToken: "token-2",
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

beforeEach(() => {
  getB2Auth.mockReset()
  clearB2AuthCache.mockReset()
  getB2Auth.mockResolvedValueOnce(firstAuth).mockResolvedValue(secondAuth)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("b2-direct 401 retry", () => {
  test("retries once after a 401 and returns the upload target", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(
        jsonResponse({
          uploadUrl: "https://upload.b2.example",
          authorizationToken: "upload-token",
        })
      )
    vi.stubGlobal("fetch", fetchMock)

    const { createDirectUploadTarget } = await import(
      "@/features/upload/server/b2-direct"
    )

    await expect(createDirectUploadTarget()).resolves.toEqual({
      uploadUrl: "https://upload.b2.example",
      authorizationToken: "upload-token",
    })
    expect(clearB2AuthCache).toHaveBeenCalledTimes(1)
    expect(getB2Auth).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      headers: expect.objectContaining({ Authorization: "token-2" }),
    })
  })

  test("surfaces the Backblaze error after the retry also fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
        .mockResolvedValueOnce(
          jsonResponse({ message: "bucket is missing" }, 400)
        )
    )

    const { createDirectUploadTarget } = await import(
      "@/features/upload/server/b2-direct"
    )

    await expect(createDirectUploadTarget()).rejects.toThrow("bucket is missing")
  })

  test("returns null when file info is missing after a successful retry path", async () => {
    getB2Auth.mockReset()
    getB2Auth.mockResolvedValue(firstAuth)
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ message: "not found" }, 404))
    )

    const { getDirectFileInfo } = await import(
      "@/features/upload/server/b2-direct"
    )

    await expect(getDirectFileInfo("missing")).resolves.toBeNull()
  })
})
