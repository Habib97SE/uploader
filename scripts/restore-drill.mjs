import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { createClient } from "@libsql/client"
import { backupKey, restoreEncryptedBackup } from "../database/backup.ts"
import { migrateDatabase, assertSchemaCurrent } from "../database/migrations.ts"

const [file] = process.argv.slice(2)
if (!file) throw new Error("Usage: npm run db:restore-drill -- <encrypted-backup-file>")
const key = backupKey(process.env.DATABASE_BACKUP_KEY)
const directory = await mkdtemp(path.join(tmpdir(), "gallery-restore-drill-"))
const db = createClient({ url: `file:${path.join(directory, "restore.sqlite")}` })
try {
  const result = await restoreEncryptedBackup(db, await readFile(file), key)
  await migrateDatabase(db)
  await assertSchemaCurrent(db)
  console.log(`Restore drill passed: ${result.tables} tables verified and schema upgraded in an isolated temporary database`)
} catch {
  console.error("Restore drill failed. Check the backup, encryption key, and schema compatibility.")
  process.exitCode = 1
} finally {
  db.close()
  await rm(directory, { recursive: true, force: true })
}
