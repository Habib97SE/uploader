/** @vitest-environment node */
import { describe, expect, test, vi } from "vitest"

const handleUploadPart = vi.fn()

vi.mock("@/features/upload/server", () => ({
  handleUploadPart: (...args: unknown[]) => handleUploadPart(...args),
}))

describe("POST /api/upload/part", () => {
  test("forwards the request to the part handler", async () => {
    handleUploadPart.mockResolvedValue(
      Response.json({ uploadUrl: "https://b2.example/part" })
    )
    const { POST } = await import("@/app/api/upload/part/route")
    const request = new Request("http://localhost:3000/api/upload/part", {
      method: "POST",
    })

    const response = await POST(request)

    expect(handleUploadPart).toHaveBeenCalledWith(request)
    await expect(response.json()).resolves.toEqual({
      uploadUrl: "https://b2.example/part",
    })
  })
})
