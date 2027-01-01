import "server-only"

import { io } from "next/cache"

import { FileDeleteError } from "@/features/files/server/errors"
import { getDb } from "@/lib/db"
import { isSafeObjectKey, storage } from "@/lib/storage"

export async function listTrash() {
  await io()
  const db = await getDb()
  const result = await db.execute(`SELECT file_name, content_length, deleted_at,
    purge_after, state FROM trash_files ORDER BY deleted_at DESC`)
  return result.rows.map(row => ({
    fileName: String(row.file_name), contentLength: Number(row.content_length),
    deletedAt: Number(row.deleted_at), purgeAfter: Number(row.purge_after), state: String(row.state),
  }))
}

export async function restoreTrash(fileName: unknown) {
  if (typeof fileName !== "string" || !isSafeObjectKey(fileName)) {
    throw new FileDeleteError("Missing file name")
  }
  const db = await getDb()
  const result = await db.execute({
    sql: "DELETE FROM trash_files WHERE file_name = ? AND state = 'trashed' AND purge_after > ?",
    args: [fileName, Date.now()],
  })
  if (result.rowsAffected === 0) {
    throw new FileDeleteError("This file is no longer available to restore", 409)
  }
  // Revoked file links deliberately stay revoked after restoration.
  return { restored: 1 }
}

export async function getTrashSnapshot() {
  const files = await listTrash()
  return { files, now: Date.now() }
}

export async function purgeExpiredTrash(now = Date.now(), limit = 20) {
  const db = await getDb()
  const result = await db.execute({
    sql: "SELECT file_name, file_id FROM trash_files WHERE purge_after <= ? ORDER BY purge_after LIMIT ?",
    args: [now, limit],
  })
  let purged = 0
  let failed = 0
  for (const row of result.rows) {
    const name = String(row.file_name)
    const id = String(row.file_id)
    // Once claimed, restore cannot race an irreversible storage operation.
    const claim = await db.execute({
      sql: `UPDATE trash_files SET state = 'purging', last_error = NULL
        WHERE file_name = ? AND file_id = ? AND purge_after <= ?`,
      args: [name, id, now],
    })
    if (claim.rowsAffected === 0) continue
    try {
      await storage.deleteObject(name, id)
      await db.batch([
        { sql: "DELETE FROM collection_items WHERE file_name = ?", args: [name] },
        { sql: "UPDATE collections SET cover_file_name = NULL WHERE cover_file_name = ?", args: [name] },
        { sql: "UPDATE file_shares SET revoked_at = ? WHERE file_name = ? AND revoked_at IS NULL", args: [now, name] },
        { sql: "DELETE FROM trash_files WHERE file_name = ? AND file_id = ? AND state = 'purging'", args: [name, id] },
      ], "write")
      purged++
    } catch {
      failed++
      await db.execute({
        sql: "UPDATE trash_files SET last_error = 'Purge failed; will retry' WHERE file_name = ? AND file_id = ?",
        args: [name, id],
      })
    }
  }
  return { purged, failed }
}
