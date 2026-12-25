/** @vitest-environment node */
import { beforeEach, describe, expect, test, vi } from "vitest"

const requireApiSession = vi.fn()
const downloadB2File = vi.fn()

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/files/server")>()
  return {
    ...actual,
    downloadB2File: (...args: unknown[]) => downloadB2File(...args),
  }
})

beforeEach(() => {
  requireApiSession.mockReset()
  downloadB2File.mockReset()
  requireApiSession.mockResolvedValue(null)
})

describe("GET /api/files/preview", () => {
  test("returns 401 when there is no session", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { GET } = await import("@/app/api/files/preview/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(401)
    expect(downloadB2File).not.toHaveBeenCalled()
  })

  test("returns 400 for a missing or unsafe file name", async () => {
    const { GET } = await import("@/app/api/files/preview/route")

    const missing = await GET(
      new Request("http://localhost:3000/api/files/preview")
    )
    expect(missing.status).toBe(400)
    await expect(missing.json()).resolves.toEqual({ error: "Missing file name" })

    const unsafe = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-15/../secret.jpg"
      )
    )
    expect(unsafe.status).toBe(400)
    await expect(unsafe.json()).resolves.toEqual({ error: "Missing file name" })
    expect(downloadB2File).not.toHaveBeenCalled()
  })

  test("returns 404 when Backblaze cannot find the file", async () => {
    downloadB2File.mockResolvedValue(
      new Response("missing", { status: 404 })
    )
    const { GET } = await import("@/app/api/files/preview/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      error: "Could not open that file",
    })
  })

  test("streams a stored file for a signed-in preview", async () => {
    downloadB2File.mockResolvedValue(
      new Response("image-bytes", {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    )
    const { GET } = await import("@/app/api/files/preview/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("image/jpeg")
    expect(response.headers.get("cache-control")).toBe("private, max-age=60")
    await expect(response.text()).resolves.toBe("image-bytes")
  })

  test.each(["image/svg+xml", "text/html", "application/pdf", ""])(
    "downloads a stored %j file instead of displaying it",
    async (contentType) => {
      downloadB2File.mockResolvedValue(
        new Response("<svg/>", { headers: { "content-type": contentType } })
      )
      const { GET } = await import("@/app/api/files/preview/route")

      const response = await GET(
        new Request(
          "http://localhost:3000/api/files/preview?fileName=2024-06-15/1-x.svg"
        )
      )

      expect(response.headers.get("content-disposition")).toBe("attachment")
      expect(response.headers.get("content-type")).toBe(
        "application/octet-stream"
      )
    }
  )
})
