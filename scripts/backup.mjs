import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { createClient } from "@libsql/client"
import { backupKey, exportEncryptedBackup, restoreEncryptedBackup } from "../database/backup.ts"

const [action, file] = process.argv.slice(2)
if (!["export", "restore"].includes(action) || !file) throw new Error("Usage: npm run db:backup -- export|restore <backup-file>")
const restoring = action === "restore"
const url = (restoring ? process.env.BACKUP_RESTORE_DATABASE_URL : process.env.TURSO_DATABASE_URL)?.trim()
const authToken = (restoring ? process.env.BACKUP_RESTORE_AUTH_TOKEN : process.env.TURSO_AUTH_TOKEN) || undefined
if (!url) throw new Error(restoring ? "BACKUP_RESTORE_DATABASE_URL is required" : "TURSO_DATABASE_URL is required")
if (restoring && url === process.env.TURSO_DATABASE_URL?.trim()) throw new Error("Restore must target a separate empty database")
const key = backupKey(process.env.DATABASE_BACKUP_KEY)
if (url.startsWith("file:")) await mkdir(path.dirname(path.resolve(url.slice(5))), { recursive: true })
const db = createClient({ url, authToken })
try {
  if (restoring) {
    const result = await restoreEncryptedBackup(db, await readFile(file), key)
    console.log(`Restored and verified ${result.tables} tables from ${result.createdAt}`)
  } else {
    const backup = await exportEncryptedBackup(db, key)
    await mkdir(path.dirname(path.resolve(file)), { recursive: true })
    await writeFile(file, backup, { mode: 0o600, flag: "wx" })
    console.log("Encrypted database backup written")
  }
} catch {
  // Avoid printing credentials, rows, or provider URLs in CI logs.
  console.error("Database backup operation failed. Check the key, schema, destination, and database access.")
  process.exitCode = 1
} finally { db.close() }
