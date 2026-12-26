/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import type { StoredFile } from "@/lib/b2"

const requireApiSession = vi.fn()
const listB2Files = vi.fn()
const downloadB2Object = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", () => ({
  listB2Files: (...args: unknown[]) => listB2Files(...args),
  downloadB2Object: (...args: unknown[]) => downloadB2Object(...args),
}))

const holiday: StoredFile = {
  fileId: "holiday-1",
  fileName: "2024-06-15/1-holiday.jpg",
  contentType: "image/jpeg",
  contentLength: 2048,
  uploadedAt: 1,
  takenAt: 1,
}

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-shares-api-"))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  requireApiSession.mockReset()
  listB2Files.mockReset()
  downloadB2Object.mockReset()
  requireApiSession.mockResolvedValue(null)
  listB2Files.mockResolvedValue([holiday])
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.execute("DELETE FROM file_shares")
})

function jsonRequest(
  url: string,
  method: string,
  body?: unknown,
  origin = "http://localhost:3000"
) {
  return new Request(url, {
    method,
    headers: {
      origin,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe("shares API", () => {
  test("returns 401 when creating a share without a session", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { POST } = await import("@/app/api/shares/route")

    const response = await POST(
      jsonRequest("http://localhost:3000/api/shares", "POST", {
        fileName: holiday.fileName,
        preset: "7d",
      })
    )
    expect(response.status).toBe(401)
  })

  test("returns 403 when the origin is not allowed", async () => {
    const { POST } = await import("@/app/api/shares/route")
    const response = await POST(
      jsonRequest(
        "http://localhost:3000/api/shares",
        "POST",
        { fileName: holiday.fileName, preset: "7d" },
        "https://evil.example"
      )
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })

  test("creates a share and streams it without a session", async () => {
    const { POST } = await import("@/app/api/shares/route")
    const created = await POST(
      jsonRequest("http://localhost:3000/api/shares", "POST", {
        fileName: holiday.fileName,
        preset: "1d",
      })
    )
    expect(created.status).toBe(201)
    const { share } = (await created.json()) as {
      share: { path: string; id: string }
    }
    const token = share.path.slice("/s/".length)

    downloadB2Object.mockResolvedValue(
      new Response("image-bytes", {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    )

    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { GET } = await import("@/app/api/shares/[id]/media/route")
    const media = await GET(new Request(`http://localhost:3000/api/shares/${token}/media`), {
      params: Promise.resolve({ id: token }),
    })

    expect(media.status).toBe(200)
    expect(media.headers.get("content-type")).toBe("image/jpeg")
    expect(media.headers.get("cache-control")).toBe("private, no-store")
    await expect(media.text()).resolves.toBe("image-bytes")
    expect(requireApiSession).toHaveBeenCalledTimes(1)
  })

  test("returns 404 for an unknown or expired public token", async () => {
    const { GET } = await import("@/app/api/shares/[id]/media/route")
    const missing = await GET(
      new Request(
        "http://localhost:3000/api/shares/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/media"
      ),
      {
        params: Promise.resolve({
          id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        }),
      }
    )

    expect(missing.status).toBe(404)
    await expect(missing.json()).resolves.toEqual({
      error: "This share link is no longer available",
    })
    expect(downloadB2Object).not.toHaveBeenCalled()
  })
})
