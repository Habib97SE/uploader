/** @vitest-environment node */
import { beforeEach, describe, expect, test, vi } from "vitest"

const requireApiSession = vi.fn()
const downloadFile = vi.fn()
const downloadObject = vi.fn()
const listFiles = vi.fn()

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/files/server")>()
  return {
    ...actual,
    downloadFile: (...args: unknown[]) => downloadFile(...args),
    downloadObject: (...args: unknown[]) => downloadObject(...args),
    listFiles: (...args: unknown[]) => listFiles(...args),
  }
})

beforeEach(() => {
  requireApiSession.mockReset()
  downloadFile.mockReset()
  downloadObject.mockReset()
  listFiles.mockReset()
  requireApiSession.mockResolvedValue(null)
})

describe("GET /api/files/download", () => {
  test("returns 401 when there is no session", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { GET } = await import("@/app/api/files/download/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/download?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(401)
    expect(downloadFile).not.toHaveBeenCalled()
  })

  test("returns 400 for a missing or unsafe file name", async () => {
    const { GET } = await import("@/app/api/files/download/route")

    const missing = await GET(
      new Request("http://localhost:3000/api/files/download")
    )
    expect(missing.status).toBe(400)
    await expect(missing.json()).resolves.toEqual({ error: "Missing file name" })

    const unsafe = await GET(
      new Request(
        "http://localhost:3000/api/files/download?fileName=2024-06-15/../secret.jpg"
      )
    )
    expect(unsafe.status).toBe(400)
    expect(downloadFile).not.toHaveBeenCalled()
  })

  test("returns 404 when Backblaze cannot find the file", async () => {
    downloadFile.mockResolvedValue(new Response("missing", { status: 404 }))
    const { GET } = await import("@/app/api/files/download/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/download?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      error: "Could not open that file",
    })
  })

  test("streams the original file as an attachment", async () => {
    downloadFile.mockResolvedValue(
      new Response("image-bytes", {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    )
    const { GET } = await import("@/app/api/files/download/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/download?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("image/jpeg")
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="holiday.jpg"; filename*=UTF-8\'\'holiday.jpg'
    )
    await expect(response.text()).resolves.toBe("image-bytes")
  })

  test("streams a zip when several originals are requested", async () => {
    listFiles.mockResolvedValue([
      { fileName: "2024-06-15/1-holiday.jpg" },
      { fileName: "2024-06-16/1-clip.mp4" },
    ])
    downloadObject.mockImplementation(async (fileName: string) => {
      return new Response(fileName.endsWith(".mp4") ? "clip-bytes" : "image-bytes", {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
      })
    })
    const { GET } = await import("@/app/api/files/download/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/download?fileName=2024-06-15/1-holiday.jpg&fileName=2024-06-16/1-clip.mp4"
      )
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/zip")
    expect(response.headers.get("content-disposition")).toContain(
      'filename="gallery-backup.zip"'
    )
    const bytes = Buffer.from(await response.arrayBuffer())
    expect(bytes.subarray(0, 2).toString()).toBe("PK")
    expect(bytes.includes(Buffer.from("holiday.jpg"))).toBe(true)
    expect(bytes.includes(Buffer.from("clip.mp4"))).toBe(true)
  })
})
