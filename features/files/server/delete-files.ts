import "server-only"

import { io } from "next/cache"

import { parseDeleteFileNames } from "@/features/files/lib/delete"
import { FileDeleteError } from "@/features/files/server/errors"
import { deleteFile, listFiles } from "@/features/files/server"
import { isSafeObjectKey } from "@/lib/storage"
import { getDb } from "@/lib/db"

async function dropDeletedFileOverlays(fileNames: string[]) {
  if (fileNames.length === 0) return

  const db = await getDb()
  const placeholders = fileNames.map(() => "?").join(", ")
  await db.execute({
    sql: `DELETE FROM collection_items WHERE file_name IN (${placeholders})`,
    args: fileNames,
  })
  await db.execute({
    sql: `UPDATE collections
          SET cover_file_name = NULL
          WHERE cover_file_name IN (${placeholders})`,
    args: fileNames,
  })
  await db.execute({
    sql: `UPDATE file_shares
          SET revoked_at = ?
          WHERE file_name IN (${placeholders}) AND revoked_at IS NULL`,
    args: [Date.now(), ...fileNames],
  })
}

export async function deleteGalleryFiles(fileNamesValue: unknown) {
  await io()
  const parsed = parseDeleteFileNames(fileNamesValue)
  if ("error" in parsed) {
    throw new FileDeleteError(parsed.error)
  }

  for (const fileName of parsed.fileNames) {
    if (!isSafeObjectKey(fileName)) {
      throw new FileDeleteError("Missing file name")
    }
  }

  const catalog = await listFiles()
  const byName = new Map(catalog.map((file) => [file.fileName, file]))
  const deleted: string[] = []

  try {
    for (const fileName of parsed.fileNames) {
      const file = byName.get(fileName)
      if (!file) continue
      await deleteFile(file.fileName, file.fileId)
      deleted.push(file.fileName)
    }
  } catch (error) {
    await dropDeletedFileOverlays(deleted)
    throw error instanceof FileDeleteError
      ? error
      : new FileDeleteError("Could not delete those files", 502)
  }

  await dropDeletedFileOverlays(deleted)
  return { deleted: deleted.length }
}
