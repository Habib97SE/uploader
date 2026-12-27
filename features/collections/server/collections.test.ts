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

const listFiles = vi.fn()

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-collections-"))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  listFiles.mockReset()
  listFiles.mockResolvedValue([holiday])
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.batch(
    ["DELETE FROM collection_items", "DELETE FROM collections"],
    "write"
  )
})

describe("collections store", () => {
  test("creates unique names and rejects duplicates", async () => {
    const { createCollection } = await import(
      "@/features/collections/server/collections"
    )

    const created = await createCollection("Favorites")
    expect(created.name).toBe("Favorites")
    expect(created.itemCount).toBe(0)

    await expect(createCollection("favorites")).rejects.toMatchObject({
      message: "A collection with that name already exists",
      status: 409,
    })
  })

  test("adds a gallery file and ignores a missing B2 key on read", async () => {
    const {
      addFileToCollection,
      createCollection,
      getCollection,
      listCollections,
    } = await import("@/features/collections/server")

    const created = await createCollection("Trip")
    await addFileToCollection(created.id, holiday.fileName)
    await addFileToCollection(created.id, holiday.fileName)

    const listed = await listCollections([holiday])
    expect(listed[0]?.itemCount).toBe(1)
    expect(listed[0]?.coverFileName).toBe(holiday.fileName)

    const hidden = await getCollection(created.id, [])
    expect(hidden.itemCount).toBe(0)
    expect(hidden.fileNames).toEqual([])
  })

  test("rejects adding a file that is not in the gallery", async () => {
    const { addFileToCollection, createCollection } = await import(
      "@/features/collections/server"
    )
    const created = await createCollection("Trip")

    await expect(
      addFileToCollection(created.id, "2024-06-15/1-missing.jpg")
    ).rejects.toMatchObject({
      status: 404,
    })
  })

  test("renames, removes a file, and deletes the collection", async () => {
    const {
      addFileToCollection,
      createCollection,
      deleteCollection,
      getCollection,
      removeFileFromCollection,
      renameCollection,
    } = await import("@/features/collections/server")

    const created = await createCollection("Trip")
    await addFileToCollection(created.id, holiday.fileName)
    const renamed = await renameCollection(created.id, "Holiday")
    expect(renamed.name).toBe("Holiday")

    const afterRemove = await removeFileFromCollection(
      created.id,
      holiday.fileName
    )
    expect(afterRemove.itemCount).toBe(0)

    await deleteCollection(created.id)
    await expect(getCollection(created.id, [holiday])).rejects.toMatchObject({
      status: 404,
    })
  })

  test("uses a chosen cover and falls back when that file leaves the collection", async () => {
    const clip: StoredFile = {
      fileId: "clip-1",
      fileName: "2024-06-16/1-clip.mp4",
      contentType: "video/mp4",
      contentLength: 4096,
      uploadedAt: 2,
      takenAt: 2,
    }
    listFiles.mockResolvedValue([holiday, clip])

    const {
      addFilesToCollection,
      createCollection,
      listCollections,
      removeFileFromCollection,
      setCollectionCover,
    } = await import("@/features/collections/server")

    const created = await createCollection("Trip")
    await addFilesToCollection(created.id, [holiday.fileName, clip.fileName])

    const chosen = await setCollectionCover(created.id, holiday.fileName)
    expect(chosen.coverFileName).toBe(holiday.fileName)

    const listed = await listCollections([holiday, clip])
    expect(listed[0]?.coverFileName).toBe(holiday.fileName)

    await expect(
      setCollectionCover(created.id, "2024-06-15/1-missing.jpg")
    ).rejects.toMatchObject({
      message: "That file is not in this collection",
      status: 404,
    })

    const afterRemove = await removeFileFromCollection(
      created.id,
      holiday.fileName
    )
    expect(afterRemove.coverFileName).toBe(clip.fileName)
  })

  test("adds several gallery files and reports full membership", async () => {
    const clip: StoredFile = {
      fileId: "clip-1",
      fileName: "2024-06-16/1-clip.mp4",
      contentType: "video/mp4",
      contentLength: 4096,
      uploadedAt: 2,
      takenAt: 2,
    }
    listFiles.mockResolvedValue([holiday, clip])

    const {
      addFilesToCollection,
      createCollection,
      getCollection,
      listCollectionMembership,
    } = await import("@/features/collections/server")

    const created = await createCollection("Trip")
    await addFilesToCollection(created.id, [holiday.fileName, clip.fileName])
    await addFilesToCollection(created.id, [holiday.fileName, clip.fileName])

    const detail = await getCollection(created.id, [holiday, clip])
    expect(detail.fileNames.sort()).toEqual(
      [clip.fileName, holiday.fileName].sort()
    )

    await expect(
      listCollectionMembership([holiday.fileName, clip.fileName])
    ).resolves.toEqual([
      { id: created.id, name: "Trip", containsFile: true },
    ])
    await expect(listCollectionMembership(holiday.fileName)).resolves.toEqual([
      { id: created.id, name: "Trip", containsFile: true },
    ])
  })
})
