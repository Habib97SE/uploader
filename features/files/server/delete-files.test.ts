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

const listFiles = vi.fn()
const deleteFile = vi.fn()

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
  deleteFile: (...args: unknown[]) => deleteFile(...args),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-delete-files-"))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  listFiles.mockReset()
  deleteFile.mockReset()
  listFiles.mockResolvedValue([holiday, clip])
  deleteFile.mockResolvedValue(undefined)
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.batch(
    [
      "DELETE FROM collection_items",
      "DELETE FROM collections",
      "DELETE FROM file_shares",
    ],
    "write"
  )
})

describe("deleteGalleryFiles", () => {
  test("rejects unsafe keys before talking to storage", async () => {
    const { deleteGalleryFiles } = await import(
      "@/features/files/server/delete-files"
    )

    await expect(
      deleteGalleryFiles(["../secret.jpg"])
    ).rejects.toMatchObject({
      message: "Missing file name",
      status: 400,
    })
    expect(listFiles).not.toHaveBeenCalled()
    expect(deleteFile).not.toHaveBeenCalled()
  })

  test("deletes listed files and drops overlay rows", async () => {
    const { createCollection, addFileToCollection } = await import(
      "@/features/collections/server/collections"
    )
    const { createShare, listSharesForFile } = await import(
      "@/features/shares/server/shares"
    )
    const { deleteGalleryFiles } = await import(
      "@/features/files/server/delete-files"
    )

    const collection = await createCollection("Trip")
    await addFileToCollection(collection.id, holiday.fileName)
    await createShare({ fileName: holiday.fileName, preset: "never" })

    await expect(
      deleteGalleryFiles([holiday.fileName, "missing/1-gone.jpg"])
    ).resolves.toEqual({ deleted: 1 })

    expect(deleteFile).toHaveBeenCalledWith(holiday.fileName, holiday.fileId)
    const { getCollection } = await import(
      "@/features/collections/server/collections"
    )
    await expect(
      getCollection(collection.id, [holiday, clip])
    ).resolves.toMatchObject({
      itemCount: 0,
      fileNames: [],
    })
    await expect(listSharesForFile(holiday.fileName)).resolves.toEqual([])
  })

  test("cleans overlays for files deleted before a later failure", async () => {
    const { createCollection, addFileToCollection, getCollection } =
      await import("@/features/collections/server/collections")
    const { deleteGalleryFiles } = await import(
      "@/features/files/server/delete-files"
    )

    const collection = await createCollection("Trip")
    await addFileToCollection(collection.id, holiday.fileName)
    await addFileToCollection(collection.id, clip.fileName)
    deleteFile
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("b2 down"))

    await expect(
      deleteGalleryFiles([holiday.fileName, clip.fileName])
    ).rejects.toMatchObject({
      message: "Could not delete those files",
      status: 502,
    })

    await expect(
      getCollection(collection.id, [holiday, clip])
    ).resolves.toMatchObject({
      fileNames: [clip.fileName],
    })
  })
})
