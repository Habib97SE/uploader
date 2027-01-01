/** @vitest-environment node */
import { randomBytes } from "node:crypto"
import { createClient } from "@libsql/client"
import { describe, expect, test } from "vitest"
import { exportEncryptedBackup, restoreEncryptedBackup } from "./backup"
import { assertSchemaCurrent, migrateDatabase } from "./migrations"

describe("encrypted database recovery", () => {
  test("refuses an empty source instead of recording a successful empty backup", async () => {
    const db = createClient({ url: ":memory:" })
    try {
      await expect(exportEncryptedBackup(db, randomBytes(32))).rejects.toThrow("no initialized gallery owner")
    } finally { db.close() }
  })

  test("restores a full schema and verifies rows, indexes, and original owner", async () => {
    const source = createClient({ url: ":memory:" })
    const target = createClient({ url: ":memory:" })
    try {
      await migrateDatabase(source)
      await source.execute("INSERT INTO collections VALUES ('trip', 'Trip', 'trip', NULL, 1, 1)")
      await source.execute("CREATE TABLE binary_sample (data BLOB)")
      await source.execute({ sql: "INSERT INTO binary_sample VALUES (?)", args: [Buffer.from([1, 2, 255])] })
      const key = randomBytes(32)
      const bytes = await exportEncryptedBackup(source, key)
      expect(bytes.includes(Buffer.from("CREATE TABLE"))).toBe(false)
      const result = await restoreEncryptedBackup(target, bytes, key)
      expect(result.tables).toBeGreaterThan(10)
      expect((await target.execute("SELECT * FROM collections")).rows).toEqual((await source.execute("SELECT * FROM collections")).rows)
      expect((await target.execute("SELECT * FROM meta")).rows).toEqual((await source.execute("SELECT * FROM meta")).rows)
      expect((await target.execute("SELECT * FROM binary_sample")).rows).toEqual((await source.execute("SELECT * FROM binary_sample")).rows)
      await expect(assertSchemaCurrent(target)).resolves.toBeUndefined()
      await expect(restoreEncryptedBackup(target, bytes, key)).rejects.toThrow("empty database")
      expect((await target.execute("SELECT COUNT(*) AS count FROM collections")).rows[0].count).toBe(1)
    } finally { source.close(); target.close() }
  })

  test("wrong keys and damaged backups leave the destination untouched", async () => {
    const source = createClient({ url: ":memory:" })
    const target = createClient({ url: ":memory:" })
    try {
      await migrateDatabase(source)
      const key = randomBytes(32)
      const bytes = await exportEncryptedBackup(source, key)
      await expect(restoreEncryptedBackup(target, bytes, randomBytes(32))).rejects.toThrow()
      bytes[bytes.length - 1] ^= 1
      await expect(restoreEncryptedBackup(target, bytes, key)).rejects.toThrow()
      expect((await target.execute("SELECT * FROM sqlite_master")).rows).toHaveLength(0)
    } finally { source.close(); target.close() }
  })
})
