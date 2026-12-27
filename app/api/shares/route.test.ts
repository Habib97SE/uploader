/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import type { StoredFile } from "@/lib/storage/types"

const requireApiSession = vi.fn()
const listFiles = vi.fn()
const downloadObject = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
  listObjects: (...args: unknown[]) => listFiles(...args),
  downloadObject: (...args: unknown[]) => downloadObject(...args),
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
  listFiles.mockReset()
  downloadObject.mockReset()
  requireApiSession.mockResolvedValue(null)
  listFiles.mockResolvedValue([holiday])
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.batch(
    [
      "DELETE FROM file_share_accesses",
      "DELETE FROM share_pin_attempts",
      "DELETE FROM file_shares",
      "DELETE FROM collection_shares",
      "DELETE FROM collection_items",
      "DELETE FROM collections",
    ],
    "write"
  )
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

    downloadObject.mockResolvedValue(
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
    expect(media.headers.get("accept-ranges")).toBe("bytes")
    await expect(media.text()).resolves.toBe("image-bytes")
    expect(requireApiSession).toHaveBeenCalledTimes(1)
  })

  test("forwards a byte range for shared media", async () => {
    const { POST } = await import("@/app/api/shares/route")
    const created = await POST(
      jsonRequest("http://localhost:3000/api/shares", "POST", {
        fileName: holiday.fileName,
        preset: "1d",
      })
    )
    const { share } = (await created.json()) as {
      share: { path: string }
    }
    const token = share.path.slice("/s/".length)

    downloadObject.mockResolvedValue(
      new Response("im", {
        status: 206,
        headers: {
          "content-type": "image/jpeg",
          "content-length": "2",
          "content-range": "bytes 0-1/11",
        },
      })
    )

    const { GET } = await import("@/app/api/shares/[id]/media/route")
    const media = await GET(
      new Request(`http://localhost:3000/api/shares/${token}/media`, {
        headers: { Range: "bytes=0-1" },
      }),
      { params: Promise.resolve({ id: token }) }
    )

    expect(downloadObject).toHaveBeenCalledWith(holiday.fileName, "bytes=0-1")
    expect(media.status).toBe(206)
    expect(media.headers.get("content-range")).toBe("bytes 0-1/11")
    await expect(media.text()).resolves.toBe("im")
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
    expect(downloadObject).not.toHaveBeenCalled()
  })

  test("keeps PIN-protected media locked until the visitor unlocks it", async () => {
    const { POST } = await import("@/app/api/shares/route")
    const created = await POST(
      jsonRequest("http://localhost:3000/api/shares", "POST", {
        fileName: holiday.fileName,
        preset: "1d",
        pin: "1357",
      })
    )
    expect(created.status).toBe(201)
    const { share } = (await created.json()) as {
      share: { id: string; path: string; pinRequired: boolean }
    }
    expect(share.pinRequired).toBe(true)
    const token = share.path.slice("/s/".length)
    const { createShareUnlockChallenge } = await import(
      "@/features/shares/server/bot"
    )
    const challenge = createShareUnlockChallenge(share.id, Date.now() - 1000)

    const { GET } = await import("@/app/api/shares/[id]/media/route")
    const locked = await GET(
      new Request(`http://localhost:3000/api/shares/${token}/media`),
      { params: Promise.resolve({ id: token }) }
    )
    expect(locked.status).toBe(401)
    await expect(locked.json()).resolves.toEqual({ error: "PIN required" })
    expect(downloadObject).not.toHaveBeenCalled()

    const { POST: unlock } = await import("@/app/api/shares/[id]/unlock/route")
    const wrong = await unlock(
      jsonRequest(`http://localhost:3000/api/shares/${token}/unlock`, "POST", {
        pin: "0000",
        challenge,
        website: "",
      }),
      { params: Promise.resolve({ id: token }) }
    )
    expect(wrong.status).toBe(400)

    const unlocked = await unlock(
      jsonRequest(`http://localhost:3000/api/shares/${token}/unlock`, "POST", {
        pin: "1357",
        challenge,
        website: "",
      }),
      { params: Promise.resolve({ id: token }) }
    )
    expect(unlocked.status).toBe(200)
    const cookie = unlocked.headers.get("set-cookie")
    expect(cookie).toMatch(/gallery_share_/)

    downloadObject.mockResolvedValue(
      new Response("image-bytes", {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    )
    const media = await GET(
      new Request(`http://localhost:3000/api/shares/${token}/media`, {
        headers: { cookie: cookie?.split(";")[0] ?? "" },
      }),
      { params: Promise.resolve({ id: token }) }
    )
    expect(media.status).toBe(200)
    await expect(media.text()).resolves.toBe("image-bytes")
  })

  test("creates a collection share and streams only member files", async () => {
    const { POST: createCollection } = await import(
      "@/app/api/collections/route"
    )
    const createdCollection = await createCollection(
      jsonRequest("http://localhost:3000/api/collections", "POST", {
        name: "Trip",
      })
    )
    const { collection } = (await createdCollection.json()) as {
      collection: { id: string }
    }
    const { POST: addItem } = await import(
      "@/app/api/collections/[id]/items/route"
    )
    await addItem(
      jsonRequest(
        `http://localhost:3000/api/collections/${collection.id}/items`,
        "POST",
        { fileName: holiday.fileName }
      ),
      { params: Promise.resolve({ id: collection.id }) }
    )

    const { POST } = await import("@/app/api/shares/route")
    const created = await POST(
      jsonRequest("http://localhost:3000/api/shares", "POST", {
        collectionId: collection.id,
        preset: "1d",
      })
    )
    expect(created.status).toBe(201)
    const { share } = (await created.json()) as {
      share: { path: string; collectionId: string }
    }
    expect(share.collectionId).toBe(collection.id)
    const token = share.path.slice("/s/".length)

    downloadObject.mockResolvedValue(
      new Response("image-bytes", {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    )

    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { GET } = await import("@/app/api/shares/[id]/media/route")
    const media = await GET(
      new Request(
        `http://localhost:3000/api/shares/${token}/media?fileName=${encodeURIComponent(holiday.fileName)}`
      ),
      { params: Promise.resolve({ id: token }) }
    )
    expect(media.status).toBe(200)
    await expect(media.text()).resolves.toBe("image-bytes")

    const outsider = await GET(
      new Request(
        `http://localhost:3000/api/shares/${token}/media?fileName=${encodeURIComponent("2024-06-16/1-clip.mp4")}`
      ),
      { params: Promise.resolve({ id: token }) }
    )
    expect(outsider.status).toBe(404)
  })
})
