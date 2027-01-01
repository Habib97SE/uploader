/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"
import { createTempAuthDb, removeTempAuthDb, resetAuthState } from "@/test/auth-harness"
import type { StoredFile } from "@/lib/storage/types"

vi.mock("next/cache", () => ({ io: async () => undefined }))
const deleteObject = vi.fn()
vi.mock("@/lib/storage", async original => ({
  ...await original<typeof import("@/lib/storage")>(),
  storage: { deleteObject: (...args: unknown[]) => deleteObject(...args) },
}))
const photo: StoredFile = { fileName: "2024-06-15/1-holiday.jpg", fileId: "photo-1", contentType: "image/jpeg", contentLength: 10, uploadedAt: 1, takenAt: 1 }
vi.mock("@/features/files/server", () => ({
  listFiles: async () => (await import("@/features/trash/server/records")).excludeTrashed([photo]),
  listObjects: async () => (await import("@/features/trash/server/records")).excludeTrashed([photo]),
}))

let temp = ""
beforeAll(async () => { temp = await createTempAuthDb("gallery-trash-") })
afterAll(async () => { await removeTempAuthDb(temp) })
beforeEach(async () => { await resetAuthState(); deleteObject.mockReset().mockResolvedValue(undefined) })

async function setup() {
  const { getDb } = await import("@/lib/db")
  const { createCollection, addFileToCollection } = await import("@/features/collections/server")
  const { createShare } = await import("@/features/shares/server/shares")
  const { createCollectionShare } = await import("@/features/shares/server/collection-shares")
  const { deleteGalleryFiles } = await import("@/features/files/server/delete-files")
  const collection = await createCollection("Trip")
  await addFileToCollection(collection.id, photo.fileName)
  const link = await createShare({ fileName: photo.fileName, preset: "never" })
  const album = await createCollectionShare({ collectionId: collection.id, preset: "never" })
  await deleteGalleryFiles([photo.fileName])
  return { db: await getDb(), collection, token: link.path.split("/").at(-1)!, albumToken: album.path.split("/").at(-1)! }
}

describe("recoverable trash", () => {
  test("hides media from both kinds of public share and restores collection membership", async () => {
    const { token, albumToken, collection } = await setup()
    const { loadPublicShareView, authorizeShareMedia } = await import("@/features/shares/server/public")
    const { restoreTrash } = await import("./trash")
    expect(await loadPublicShareView(token)).toEqual({ status: "unavailable" })
    expect(await loadPublicShareView(albumToken)).toMatchObject({ status: "open", files: [] })
    expect(await authorizeShareMedia(albumToken, new Request(`http://localhost/media?fileName=${photo.fileName}`))).toEqual({ status: "unavailable" })
    await restoreTrash(photo.fileName)
    expect(await loadPublicShareView(token)).toEqual({ status: "unavailable" })
    expect(await loadPublicShareView(albumToken)).toMatchObject({ files: [{ fileName: photo.fileName }] })
    const { getCollection } = await import("@/features/collections/server")
    expect(await getCollection(collection.id, [photo])).toMatchObject({ itemCount: 1 })
    expect(deleteObject).not.toHaveBeenCalled()
  })

  test("cannot create a live file link from a stale catalog after trashing", async () => {
    await setup()
    const files = await import("@/features/files/server")
    const stale = vi.spyOn(files, "listFiles").mockResolvedValue([photo])
    try {
      const { createShare } = await import("@/features/shares/server/shares")
      await expect(createShare({ fileName: photo.fileName, preset: "never" })).rejects.toMatchObject({ status: 404 })
    } finally { stale.mockRestore() }
  })

  test("does not purge retained files; expired files cannot be restored", async () => {
    const { db } = await setup()
    const { purgeExpiredTrash, restoreTrash } = await import("./trash")
    expect(await purgeExpiredTrash()).toEqual({ purged: 0, failed: 0 })
    await db.execute("UPDATE trash_files SET purge_after = 0")
    await expect(restoreTrash(photo.fileName)).rejects.toMatchObject({ status: 409 })
    expect(await purgeExpiredTrash()).toEqual({ purged: 1, failed: 0 })
    expect(deleteObject).toHaveBeenCalledWith(photo.fileName, photo.fileId)
    expect((await db.execute("SELECT * FROM collection_items")).rows).toHaveLength(0)
    expect(await purgeExpiredTrash()).toEqual({ purged: 0, failed: 0 })
  })

  test("retains durable progress when database cleanup fails after storage deletion", async () => {
    const { db } = await setup()
    const { purgeExpiredTrash, restoreTrash } = await import("./trash")
    await db.execute("UPDATE trash_files SET purge_after = 0")
    const batch = vi.spyOn(db, "batch").mockRejectedValueOnce(new Error("temporary DB outage"))
    expect(await purgeExpiredTrash()).toEqual({ purged: 0, failed: 1 })
    batch.mockRestore()
    expect((await db.execute("SELECT state FROM trash_files")).rows[0].state).toBe("purging")
    await expect(restoreTrash(photo.fileName)).rejects.toMatchObject({ status: 409 })
    expect(await purgeExpiredTrash()).toEqual({ purged: 1, failed: 0 })
    expect(deleteObject).toHaveBeenCalledTimes(2)
    expect((await db.execute("SELECT * FROM trash_files")).rows).toHaveLength(0)
  })

  test("storage failure leaves the file hidden and the next purge retries it", async () => {
    const { db } = await setup()
    const { purgeExpiredTrash } = await import("./trash")
    await db.execute("UPDATE trash_files SET purge_after = 0")
    deleteObject.mockRejectedValueOnce(new Error("B2 unavailable"))
    expect(await purgeExpiredTrash()).toEqual({ purged: 0, failed: 1 })
    expect((await db.execute("SELECT last_error FROM trash_files")).rows[0].last_error).toBeTruthy()
    expect(await purgeExpiredTrash()).toEqual({ purged: 1, failed: 0 })
  })
})
