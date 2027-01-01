import "server-only"

import { io } from "next/cache"

import { parseDeleteFileNames } from "@/features/files/lib/delete"
import { FileDeleteError } from "@/features/files/server/errors"
import { listFiles } from "@/features/files/server"
import { TRASH_RETENTION_MS } from "@/features/trash/server/records"
import { isSafeObjectKey } from "@/lib/storage"
import { getDb } from "@/lib/db"

export async function deleteGalleryFiles(fileNamesValue: unknown) {
  await io()
  const parsed = parseDeleteFileNames(fileNamesValue)
  if ("error" in parsed) throw new FileDeleteError(parsed.error)
  if (parsed.fileNames.some(name => !isSafeObjectKey(name))) {
    throw new FileDeleteError("Missing file name")
  }
  const catalog = await listFiles()
  const requested = new Set(parsed.fileNames)
  const files = catalog.filter(file => requested.has(file.fileName))
  if (files.length === 0) return { deleted: 0 }
  const now = Date.now()
  const db = await getDb()
  // Originals and collection membership remain intact until the retention ends.
  const result = await db.batch(files.flatMap(file => [
    {
      sql: `INSERT OR IGNORE INTO trash_files
        (file_name, file_id, content_type, content_length, uploaded_at, taken_at, deleted_at, purge_after)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [file.fileName, file.fileId, file.contentType, file.contentLength,
        file.uploadedAt, file.takenAt, now, now + TRASH_RETENTION_MS],
    },
    {
      sql: "UPDATE file_shares SET revoked_at = ? WHERE file_name = ? AND revoked_at IS NULL",
      args: [now, file.fileName],
    },
  ]), "write")
  return { deleted: result.filter((_, index) => index % 2 === 0)
    .reduce((count, item) => count + item.rowsAffected, 0) }
}
