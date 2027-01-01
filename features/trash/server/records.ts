import "server-only"

import { getDb } from "@/lib/db"

export const TRASH_RETENTION_DAYS = 30
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000

export async function isTrashed(fileName: string) {
  const db = await getDb()
  const result = await db.execute({
    sql: "SELECT 1 FROM trash_files WHERE file_name = ?",
    args: [fileName],
  })
  return result.rows.length > 0
}

export async function excludeTrashed<T extends { fileName: string }>(files: T[]) {
  if (files.length === 0) return files
  const db = await getDb()
  const result = await db.execute("SELECT file_name FROM trash_files")
  const hidden = new Set(result.rows.map(row => String(row.file_name)))
  return files.filter(file => !hidden.has(file.fileName))
}
