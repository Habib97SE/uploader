/** @vitest-environment node */
import { beforeEach, describe, expect, test, vi } from "vitest"

const requireApiSession = vi.fn()
const downloadFile = vi.fn()

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/files/server")>()
  return {
    ...actual,
    downloadFile: (...args: unknown[]) => downloadFile(...args),
  }
})

beforeEach(() => {
  requireApiSession.mockReset()
  downloadFile.mockReset()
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
    expect(downloadFile).not.toHaveBeenCalled()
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
    expect(downloadFile).not.toHaveBeenCalled()
  })

  test("returns 404 when Backblaze cannot find the file", async () => {
    downloadFile.mockResolvedValue(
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
    downloadFile.mockResolvedValue(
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
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(response.headers.get("accept-ranges")).toBe("bytes")
    await expect(response.text()).resolves.toBe("image-bytes")
  })

  test("forwards a byte range for video preview", async () => {
    downloadFile.mockResolvedValue(
      new Response("vi", {
        status: 206,
        headers: {
          "content-type": "video/mp4",
          "content-length": "2",
          "content-range": "bytes 0-1/12",
        },
      })
    )
    const { GET } = await import("@/app/api/files/preview/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-16/1-clip.mp4",
        { headers: { Range: "bytes=0-1" } }
      )
    )

    expect(downloadFile).toHaveBeenCalledWith(
      "2024-06-16/1-clip.mp4",
      "bytes=0-1"
    )
    expect(response.status).toBe(206)
    expect(response.headers.get("content-type")).toBe("video/mp4")
    expect(response.headers.get("accept-ranges")).toBe("bytes")
    expect(response.headers.get("content-range")).toBe("bytes 0-1/12")
    expect(response.headers.get("content-length")).toBe("2")
    await expect(response.text()).resolves.toBe("vi")
  })

  test("returns 416 when the preview range cannot be satisfied", async () => {
    downloadFile.mockResolvedValue(
      new Response(null, {
        status: 416,
        headers: { "content-range": "bytes */12" },
      })
    )
    const { GET } = await import("@/app/api/files/preview/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-16/1-clip.mp4",
        { headers: { Range: "bytes=40-50" } }
      )
    )

    expect(response.status).toBe(416)
    expect(response.headers.get("content-range")).toBe("bytes */12")
    expect(response.headers.get("accept-ranges")).toBe("bytes")
  })

  test("turns an open range into 206 with the full object length", async () => {
    downloadFile.mockResolvedValue(
      new Response("video-bytes!", {
        status: 200,
        headers: {
          "content-type": "video/mp4",
          "content-length": "12",
        },
      })
    )
    const { GET } = await import("@/app/api/files/preview/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-16/1-clip.mp4",
        { headers: { Range: "bytes=0-" } }
      )
    )

    expect(downloadFile).toHaveBeenCalledWith(
      "2024-06-16/1-clip.mp4",
      "bytes=0-"
    )
    expect(response.status).toBe(206)
    expect(response.headers.get("content-range")).toBe("bytes 0-11/12")
    expect(response.headers.get("content-length")).toBe("12")
    await expect(response.text()).resolves.toBe("video-bytes!")
  })

  test("adds the bytes unit when a 416 range omits it", async () => {
    downloadFile.mockResolvedValue(
      new Response(null, {
        status: 416,
        headers: { "content-range": "*/12" },
      })
    )
    const { GET } = await import("@/app/api/files/preview/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-16/1-clip.mp4",
        { headers: { Range: "bytes=40-50" } }
      )
    )

    expect(response.status).toBe(416)
    expect(response.headers.get("content-range")).toBe("bytes */12")
  })

  test("answers HEAD with the full preview length", async () => {
    downloadFile.mockResolvedValue(
      new Response("v", {
        status: 206,
        headers: {
          "content-type": "video/mp4",
          "content-range": "bytes 0-0/12",
        },
      })
    )
    const { HEAD } = await import("@/app/api/files/preview/route")

    const response = await HEAD(
      new Request(
        "http://localhost:3000/api/files/preview?fileName=2024-06-16/1-clip.mp4",
        { method: "HEAD" }
      )
    )

    expect(downloadFile).toHaveBeenCalledWith(
      "2024-06-16/1-clip.mp4",
      "bytes=0-0"
    )
    expect(response.status).toBe(200)
    expect(response.headers.get("content-length")).toBe("12")
    expect(response.headers.get("accept-ranges")).toBe("bytes")
    expect(response.headers.get("connection")).toBe("close")
    await expect(response.text()).resolves.toBe("")
  })

  test.each(["image/svg+xml", "text/html", "application/pdf", ""])(
    "downloads a stored %j file instead of displaying it",
    async (contentType) => {
      downloadFile.mockResolvedValue(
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
