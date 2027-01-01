/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import type { StoredFile } from "@/lib/storage/types"

const requireApiSession = vi.fn()
const listFiles = vi.fn()
const deleteFile = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
  deleteFile: (...args: unknown[]) => deleteFile(...args),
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
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-delete-api-"))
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
  deleteFile.mockReset()
  requireApiSession.mockResolvedValue(null)
  listFiles.mockResolvedValue([holiday])
  deleteFile.mockResolvedValue(undefined)
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.batch(
    ["DELETE FROM collection_items", "DELETE FROM file_shares", "DELETE FROM trash_files"],
    "write"
  )
})

function jsonRequest(
  body?: unknown,
  origin = "http://localhost:3000"
) {
  return new Request("http://localhost:3000/api/files/delete", {
    method: "POST",
    headers: {
      origin,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

describe("POST /api/files/delete", () => {
  test("returns 401 when there is no session", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const { POST } = await import("@/app/api/files/delete/route")

    const response = await POST(
      jsonRequest({ fileNames: [holiday.fileName] })
    )
    expect(response.status).toBe(401)
    expect(deleteFile).not.toHaveBeenCalled()
  })

  test("returns 403 when the origin is not allowed", async () => {
    const { POST } = await import("@/app/api/files/delete/route")
    const response = await POST(
      jsonRequest({ fileNames: [holiday.fileName] }, "https://evil.example")
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })

  test("returns 400 for an empty or unsafe list", async () => {
    const { POST } = await import("@/app/api/files/delete/route")

    const empty = await POST(jsonRequest({ fileNames: [] }))
    expect(empty.status).toBe(400)
    await expect(empty.json()).resolves.toEqual({
      error: "Select at least one file",
    })

    const unsafe = await POST(
      jsonRequest({ fileNames: ["2024-06-15/../secret.jpg"] })
    )
    expect(unsafe.status).toBe(400)
    expect(deleteFile).not.toHaveBeenCalled()
  })

  test("moves the requested gallery files to trash without deleting the original", async () => {
    const { POST } = await import("@/app/api/files/delete/route")
    const response = await POST(jsonRequest({ fileNames: [holiday.fileName] }))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ deleted: 1 })
    expect(deleteFile).not.toHaveBeenCalled()
    const { getDb } = await import("@/lib/db")
    expect((await (await getDb()).execute("SELECT file_name FROM trash_files")).rows[0].file_name).toBe(holiday.fileName)
  })
})
