/** @vitest-environment node */
import { beforeEach, describe, expect, test, vi } from "vitest"

import { isTrashed } from "@/features/trash/server/records"
import { clearThumbCache } from "@/features/files/server/thumb"

vi.mock("@/features/trash/server/records", () => ({ isTrashed: vi.fn(async () => false) }))

const requireApiSession = vi.fn()
const downloadObject = vi.fn()

const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64"
)

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/files/server")>()
  return {
    ...actual,
    downloadObject: (...args: unknown[]) => downloadObject(...args),
  }
})

beforeEach(() => {
  vi.mocked(isTrashed).mockResolvedValue(false)
  requireApiSession.mockReset()
  downloadObject.mockReset()
  requireApiSession.mockResolvedValue(null)
  clearThumbCache()
})

describe("GET /api/files/thumb", () => {
  test("returns 401 when there is no session", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { GET } = await import("@/app/api/files/thumb/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/thumb?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(401)
    expect(downloadObject).not.toHaveBeenCalled()
  })

  test("returns 400 for a missing or unsafe file name", async () => {
    const { GET } = await import("@/app/api/files/thumb/route")

    const missing = await GET(new Request("http://localhost:3000/api/files/thumb"))
    expect(missing.status).toBe(400)
    await expect(missing.json()).resolves.toEqual({ error: "Missing file name" })

    const unsafe = await GET(
      new Request(
        "http://localhost:3000/api/files/thumb?fileName=2024-06-15/../secret.jpg"
      )
    )
    expect(unsafe.status).toBe(400)
    await expect(unsafe.json()).resolves.toEqual({ error: "Missing file name" })
    expect(downloadObject).not.toHaveBeenCalled()
  })

  test("returns 404 when Backblaze cannot find the file", async () => {
    downloadObject.mockResolvedValue(new Response("missing", { status: 404 }))
    const { GET } = await import("@/app/api/files/thumb/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/thumb?fileName=2024-06-15/1-holiday.jpg"
      )
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      error: "Could not open that file",
    })
  })

  test("returns a cached private JPEG thumbnail for a photo", async () => {
    downloadObject.mockResolvedValue(
      new Response(JPEG, {
        status: 200,
        headers: {
          "content-type": "image/jpeg",
          "content-length": String(JPEG.byteLength),
        },
      })
    )
    const { GET } = await import("@/app/api/files/thumb/route")
    const request = new Request(
      "http://localhost:3000/api/files/thumb?fileName=2024-06-15/1-holiday.jpg"
    )

    const response = await GET(request)

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("image/jpeg")
    expect(response.headers.get("cache-control")).toBe("private, max-age=86400")
    expect(response.headers.get("content-disposition")).toBe("inline")
    const body = Buffer.from(await response.arrayBuffer())
    expect(body.byteLength).toBeGreaterThan(0)
    expect(body.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]))

    downloadObject.mockClear()
    const cached = await GET(
      new Request(
        "http://localhost:3000/api/files/thumb?fileName=2024-06-15/1-holiday.jpg"
      )
    )
    expect(cached.status).toBe(200)
    expect(downloadObject).not.toHaveBeenCalled()
    vi.mocked(isTrashed).mockResolvedValue(true)
    expect((await GET(request)).status).toBe(404)
    expect(downloadObject).not.toHaveBeenCalled()
  })

  test("returns 415 for a video", async () => {
    downloadObject.mockResolvedValue(
      new Response("clip-bytes", {
        status: 200,
        headers: { "content-type": "video/mp4" },
      })
    )
    const { GET } = await import("@/app/api/files/thumb/route")

    const response = await GET(
      new Request(
        "http://localhost:3000/api/files/thumb?fileName=2024-06-16/1-clip.mp4"
      )
    )

    expect(response.status).toBe(415)
    await expect(response.json()).resolves.toEqual({
      error: "Could not make a thumbnail",
    })
  })
})
