/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import type { StoredFile } from "@/lib/storage/types"

const requireApiSession = vi.fn()
const listFiles = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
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
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-collections-api-"))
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
  requireApiSession.mockResolvedValue(null)
  listFiles.mockResolvedValue([holiday])
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.batch(
    ["DELETE FROM collection_items", "DELETE FROM collections"],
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

describe("collections API", () => {
  test("returns 401 when there is no session", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { GET } = await import("@/app/api/collections/route")

    const response = await GET(new Request("http://localhost:3000/api/collections"))
    expect(response.status).toBe(401)
  })

  test("returns 403 when the origin is not allowed", async () => {
    const { POST } = await import("@/app/api/collections/route")
    const response = await POST(
      jsonRequest(
        "http://localhost:3000/api/collections",
        "POST",
        { name: "Trip" },
        "https://evil.example"
      )
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })

  test("returns 400 for an invalid collection name", async () => {
    const { POST } = await import("@/app/api/collections/route")
    const response = await POST(
      jsonRequest("http://localhost:3000/api/collections", "POST", { name: " " })
    )

    expect(response.status).toBe(400)
  })

  test("creates a collection and adds a file", async () => {
    const { POST } = await import("@/app/api/collections/route")
    const created = await POST(
      jsonRequest("http://localhost:3000/api/collections", "POST", {
        name: "Trip",
      })
    )
    expect(created.status).toBe(201)
    const { collection } = (await created.json()) as {
      collection: { id: string }
    }

    const { POST: addItem } = await import(
      "@/app/api/collections/[id]/items/route"
    )
    const added = await addItem(
      jsonRequest(
        `http://localhost:3000/api/collections/${collection.id}/items`,
        "POST",
        { fileName: holiday.fileName }
      ),
      { params: Promise.resolve({ id: collection.id }) }
    )
    expect(added.status).toBe(200)

    const unsafe = await addItem(
      jsonRequest(
        `http://localhost:3000/api/collections/${collection.id}/items`,
        "POST",
        { fileName: "../secret.jpg" }
      ),
      { params: Promise.resolve({ id: collection.id }) }
    )
    expect(unsafe.status).toBe(400)
  })

  test("adds several files to a collection", async () => {
    const clip = {
      ...holiday,
      fileId: "clip-1",
      fileName: "2024-06-16/1-clip.mp4",
      contentType: "video/mp4",
    }
    listFiles.mockResolvedValue([holiday, clip])

    const { POST } = await import("@/app/api/collections/route")
    const created = await POST(
      jsonRequest("http://localhost:3000/api/collections", "POST", {
        name: "Trip",
      })
    )
    const { collection } = (await created.json()) as {
      collection: { id: string }
    }

    const { POST: addItem } = await import(
      "@/app/api/collections/[id]/items/route"
    )
    const added = await addItem(
      jsonRequest(
        `http://localhost:3000/api/collections/${collection.id}/items`,
        "POST",
        { fileNames: [holiday.fileName, clip.fileName] }
      ),
      { params: Promise.resolve({ id: collection.id }) }
    )
    expect(added.status).toBe(200)
    const body = (await added.json()) as {
      collection: { fileNames: string[] }
    }
    expect(body.collection.fileNames.sort()).toEqual(
      [clip.fileName, holiday.fileName].sort()
    )

    const { GET } = await import("@/app/api/collections/route")
    const membership = await GET(
      new Request(
        `http://localhost:3000/api/collections?fileName=${encodeURIComponent(holiday.fileName)}&fileName=${encodeURIComponent(clip.fileName)}`
      )
    )
    await expect(membership.json()).resolves.toEqual({
      collections: [
        { id: collection.id, name: "Trip", containsFile: true },
      ],
    })
  })

  test("sets a collection cover", async () => {
    const { POST } = await import("@/app/api/collections/route")
    const created = await POST(
      jsonRequest("http://localhost:3000/api/collections", "POST", {
        name: "Trip",
      })
    )
    const { collection } = (await created.json()) as {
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

    const { PATCH } = await import("@/app/api/collections/[id]/route")
    const updated = await PATCH(
      jsonRequest(
        `http://localhost:3000/api/collections/${collection.id}`,
        "PATCH",
        { coverFileName: holiday.fileName }
      ),
      { params: Promise.resolve({ id: collection.id }) }
    )
    expect(updated.status).toBe(200)
    await expect(updated.json()).resolves.toMatchObject({
      collection: { coverFileName: holiday.fileName },
    })
  })
})
