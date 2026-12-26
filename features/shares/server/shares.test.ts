/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import type { StoredFile } from "@/lib/b2"

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

const holiday: StoredFile = {
  fileId: "holiday-1",
  fileName: "2024-06-15/1-holiday.jpg",
  contentType: "image/jpeg",
  contentLength: 2048,
  uploadedAt: 1,
  takenAt: 1,
}

const listB2Files = vi.fn()

vi.mock("@/features/files/server", () => ({
  listB2Files: (...args: unknown[]) => listB2Files(...args),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-shares-"))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  listB2Files.mockReset()
  listB2Files.mockResolvedValue([holiday])
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.execute("DELETE FROM file_shares")
})

describe("share store", () => {
  test("creates a hashed token and resolves it until expiry", async () => {
    const { createShare, resolvePublicShare, listSharesForFile } = await import(
      "@/features/shares/server/shares"
    )
    const { getDb } = await import("@/lib/db")

    const created = await createShare({
      fileName: holiday.fileName,
      preset: "7d",
    })
    const token = created.path.slice("/s/".length)

    expect(created.path).toMatch(/^\/s\/[A-Za-z0-9_-]{43}$/)
    await expect(resolvePublicShare(token)).resolves.toMatchObject({
      fileName: holiday.fileName,
      contentType: "image/jpeg",
    })
    await expect(listSharesForFile(holiday.fileName)).resolves.toHaveLength(1)

    const db = await getDb()
    const stored = await db.execute("SELECT token_hash FROM file_shares")
    expect(stored.rows[0]?.token_hash).not.toBe(token)
  })

  test("hides expired and revoked links", async () => {
    const { createShare, resolvePublicShare, revokeShare } = await import(
      "@/features/shares/server/shares"
    )
    const { getDb } = await import("@/lib/db")

    const created = await createShare({
      fileName: holiday.fileName,
      preset: "never",
    })
    const token = created.path.slice("/s/".length)

    await revokeShare(created.id)
    await expect(resolvePublicShare(token)).resolves.toBeNull()

    const another = await createShare({
      fileName: holiday.fileName,
      preset: "1d",
    })
    const db = await getDb()
    await db.execute({
      sql: "UPDATE file_shares SET expires_at = ? WHERE id = ?",
      args: [Date.now() - 1, another.id],
    })
    await expect(
      resolvePublicShare(another.path.slice("/s/".length))
    ).resolves.toBeNull()
  })

  test("rejects a missing gallery file and an unsafe name", async () => {
    const { createShare } = await import("@/features/shares/server/shares")

    await expect(
      createShare({ fileName: "../secret.jpg", preset: "1d" })
    ).rejects.toMatchObject({ message: "Missing file name" })

    listB2Files.mockResolvedValue([])
    await expect(
      createShare({ fileName: holiday.fileName, preset: "1d" })
    ).rejects.toMatchObject({
      message: "That file is not in the gallery",
      status: 404,
    })
  })
})
