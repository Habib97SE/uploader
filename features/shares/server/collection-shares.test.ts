/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import type { StoredFile } from "@/lib/storage/types"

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

const clip: StoredFile = {
  fileId: "clip-1",
  fileName: "2024-06-16/1-clip.mp4",
  contentType: "video/mp4",
  contentLength: 4096,
  uploadedAt: 2,
  takenAt: 2,
}

const listObjects = vi.fn()

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listObjects(...args),
  listObjects: (...args: unknown[]) => listObjects(...args),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-collection-shares-"))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  listObjects.mockReset()
  listObjects.mockResolvedValue([holiday, clip])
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

describe("collection share store", () => {
  test("creates one hashed link that opens the current collection members", async () => {
    const { addFilesToCollection, createCollection } = await import(
      "@/features/collections/server"
    )
    const { createCollectionShare, listSharesForCollection } = await import(
      "@/features/shares/server/collection-shares"
    )
    const { authorizeShareMedia, loadPublicShareView } = await import(
      "@/features/shares/server/public"
    )
    const { getDb } = await import("@/lib/db")

    const collection = await createCollection("Trip")
    await addFilesToCollection(collection.id, [holiday.fileName, clip.fileName])
    const created = await createCollectionShare({
      collectionId: collection.id,
      preset: "7d",
    })
    const token = created.path.slice("/s/".length)

    expect(created.path).toMatch(/^\/s\/[A-Za-z0-9_-]{43}$/)
    await expect(listSharesForCollection(collection.id)).resolves.toHaveLength(1)
    const view = await loadPublicShareView(token)
    expect(view).toMatchObject({
      status: "open",
      kind: "collection",
      name: "Trip",
    })
    expect(
      view.status === "open" && view.kind === "collection"
        ? view.files.map((file) => file.fileName).sort()
        : []
    ).toEqual([clip.fileName, holiday.fileName].sort())

    await expect(
      authorizeShareMedia(
        token,
        new Request(
          `http://localhost:3000/api/shares/${token}/media?fileName=${encodeURIComponent(holiday.fileName)}`
        )
      )
    ).resolves.toMatchObject({
      status: "open",
      share: { fileName: holiday.fileName },
    })

    await expect(
      authorizeShareMedia(
        token,
        new Request(`http://localhost:3000/api/shares/${token}/media`)
      )
    ).resolves.toEqual({ status: "unavailable" })

    await expect(
      authorizeShareMedia(
        token,
        new Request(
          `http://localhost:3000/api/shares/${token}/media?fileName=${encodeURIComponent("2024-06-17/1-other.jpg")}`
        )
      )
    ).resolves.toEqual({ status: "unavailable" })

    const db = await getDb()
    const stored = await db.execute("SELECT token_hash FROM collection_shares")
    expect(stored.rows[0]?.token_hash).not.toBe(token)
  })

  test("hides files removed from the collection and dies when the collection is deleted", async () => {
    const {
      addFileToCollection,
      createCollection,
      deleteCollection,
      removeFileFromCollection,
    } = await import("@/features/collections/server")
    const { createCollectionShare } = await import(
      "@/features/shares/server/collection-shares"
    )
    const { loadPublicShareView } = await import(
      "@/features/shares/server/public"
    )

    const collection = await createCollection("Trip")
    await addFileToCollection(collection.id, holiday.fileName)
    const created = await createCollectionShare({
      collectionId: collection.id,
      preset: "never",
    })
    const token = created.path.slice("/s/".length)

    await removeFileFromCollection(collection.id, holiday.fileName)
    await expect(loadPublicShareView(token)).resolves.toMatchObject({
      status: "open",
      kind: "collection",
      files: [],
    })

    await deleteCollection(collection.id)
    await expect(loadPublicShareView(token)).resolves.toEqual({
      status: "unavailable",
    })
  })
})
