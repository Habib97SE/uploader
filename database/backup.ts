import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { gzipSync, gunzipSync } from "node:zlib"
import type { Client, InValue, Value } from "@libsql/client"

const MAGIC = Buffer.from("GALLERYDB1")
type EncodedValue = null | string | number | { bigint: string } | { blob: string }
type Backup = {
  format: 1
  createdAt: string
  tables: { name: string; sql: string; columns: string[]; rows: EncodedValue[][] }[]
  indexes: string[]
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

function encode(value: Value): EncodedValue {
  if (typeof value === "bigint") return { bigint: value.toString() }
  if (value instanceof ArrayBuffer) return { blob: Buffer.from(value).toString("base64") }
  return value
}

function decode(value: EncodedValue): InValue {
  if (value && typeof value === "object") {
    if ("bigint" in value) return BigInt(value.bigint)
    if ("blob" in value) return Buffer.from(value.blob, "base64")
    throw new Error("Invalid backup value")
  }
  return value
}

export function backupKey(value: string | undefined) {
  const key = Buffer.from(value || "", "base64")
  if (key.length !== 32) throw new Error("DATABASE_BACKUP_KEY must be a base64-encoded random 32-byte key")
  return key
}

export async function exportEncryptedBackup(db: Client, key: Buffer) {
  if (key.length !== 32) throw new Error("Invalid backup key")
  const tx = await db.transaction("read")
  const backup: Backup = { format: 1, createdAt: new Date().toISOString(), tables: [], indexes: [] }
  try {
    const schema = await tx.execute(`SELECT name, type, sql FROM sqlite_master
      WHERE name NOT LIKE 'sqlite_%' AND sql IS NOT NULL AND type IN ('table', 'index') ORDER BY name`)
    for (const row of schema.rows) {
      if (row.type === "index") { backup.indexes.push(String(row.sql)); continue }
      const name = String(row.name)
      const data = await tx.execute(`SELECT * FROM ${quote(name)}`)
      backup.tables.push({ name, sql: String(row.sql), columns: data.columns,
        rows: data.rows.map(row => data.columns.map(column => encode(row[column]))) })
    }
    const meta = backup.tables.find(table => table.name === "meta")
    const ownerKey = meta?.columns.indexOf("key") ?? -1
    const ownerValue = meta?.columns.indexOf("value") ?? -1
    if (!meta || ownerKey < 0 || ownerValue < 0 ||
        !meta.rows.some(row => row[ownerKey] === "owner_user_id" && typeof row[ownerValue] === "string" && row[ownerValue])) {
      throw new Error("Source database has no initialized gallery owner")
    }
    await tx.commit()
  } finally { tx.close() }
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  cipher.setAAD(MAGIC)
  const encrypted = Buffer.concat([cipher.update(gzipSync(JSON.stringify(backup))), cipher.final()])
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), encrypted])
}

export async function restoreEncryptedBackup(db: Client, bytes: Buffer, key: Buffer) {
  if (bytes.length < MAGIC.length + 28 || !bytes.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("Invalid backup format")
  }
  const offset = MAGIC.length
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(offset, offset + 12))
  decipher.setAAD(MAGIC)
  decipher.setAuthTag(bytes.subarray(offset + 12, offset + 28))
  const decrypted = Buffer.concat([decipher.update(bytes.subarray(offset + 28)), decipher.final()])
  const backup: Backup = JSON.parse(gunzipSync(decrypted, { maxOutputLength: 256 * 1024 * 1024 }).toString("utf8"))
  if (backup.format !== 1 || !Array.isArray(backup.tables) || !Array.isArray(backup.indexes)) throw new Error("Invalid backup payload")
  const tx = await db.transaction("write")
  try {
    const existing = await tx.execute("SELECT 1 FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' LIMIT 1")
    if (existing.rows.length) throw new Error("Restore requires an empty database; existing data was not changed")
    await tx.execute("PRAGMA defer_foreign_keys = ON")
    for (const table of backup.tables) {
      await tx.execute(table.sql)
      const sql = `INSERT INTO ${quote(table.name)} (${table.columns.map(quote).join(",")}) VALUES (${table.columns.map(() => "?").join(",")})`
      for (let offset = 0; offset < table.rows.length; offset += 100) {
        await tx.batch(table.rows.slice(offset, offset + 100).map(row => ({ sql, args: row.map(decode) })))
      }
      const count = await tx.execute(`SELECT COUNT(*) AS count FROM ${quote(table.name)}`)
      if (Number(count.rows[0]?.count) !== table.rows.length) throw new Error("Restored row count did not match")
    }
    for (const sql of backup.indexes) await tx.execute(sql)
    const integrity = await tx.execute("PRAGMA integrity_check")
    if (integrity.rows[0]?.integrity_check !== "ok") throw new Error("Restored database failed integrity check")
    await tx.commit()
  } finally { tx.close() }
  return { tables: backup.tables.length, createdAt: backup.createdAt }
}
