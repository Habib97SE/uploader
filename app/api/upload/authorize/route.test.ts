/** @vitest-environment node */
import { describe, expect, test, vi } from "vitest"

const handleUploadAuthorize = vi.fn()

vi.mock("@/features/upload/server", () => ({
  handleUploadAuthorize: (...args: unknown[]) => handleUploadAuthorize(...args),
}))

describe("POST /api/upload/authorize", () => {
  test("forwards the request to the authorize handler", async () => {
    handleUploadAuthorize.mockResolvedValue(Response.json({ mode: "simple" }))
    const { POST } = await import("@/app/api/upload/authorize/route")
    const request = new Request("http://localhost:3000/api/upload/authorize", {
      method: "POST",
    })

    const response = await POST(request)

    expect(handleUploadAuthorize).toHaveBeenCalledWith(request)
    await expect(response.json()).resolves.toEqual({ mode: "simple" })
  })
})
