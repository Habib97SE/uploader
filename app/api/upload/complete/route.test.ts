/** @vitest-environment node */
import { describe, expect, test, vi } from "vitest"

const handleUploadComplete = vi.fn()

vi.mock("@/features/upload/server", () => ({
  handleUploadComplete: (...args: unknown[]) => handleUploadComplete(...args),
}))

describe("POST /api/upload/complete", () => {
  test("forwards the request to the complete handler", async () => {
    handleUploadComplete.mockResolvedValue(Response.json({ ok: true }))
    const { POST } = await import("@/app/api/upload/complete/route")
    const request = new Request("http://localhost:3000/api/upload/complete", {
      method: "POST",
    })

    const response = await POST(request)

    expect(handleUploadComplete).toHaveBeenCalledWith(request)
    await expect(response.json()).resolves.toEqual({ ok: true })
  })
})
