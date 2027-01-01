/** @vitest-environment node */
import { createClient } from "@libsql/client"
import { describe, expect, test } from "vitest"
import { assertSchemaCurrent, migrateDatabase, SCHEMA_VERSION } from "./migrations"

describe("versioned migrations", () => {
  test("creates a fresh database and can run twice without changing the owner", async () => {
    const db = createClient({ url: ":memory:" })
    try {
      await expect(assertSchemaCurrent(db)).rejects.toThrow("migration required")
      await migrateDatabase(db)
      const owner = await db.execute("SELECT value FROM meta WHERE key = 'owner_user_id'")
      await migrateDatabase(db)
      expect((await db.execute("SELECT value FROM meta WHERE key = 'owner_user_id'")).rows).toEqual(owner.rows)
      expect((await db.execute("SELECT COUNT(*) AS count FROM schema_migrations")).rows[0].count).toBe(SCHEMA_VERSION)
      await expect(assertSchemaCurrent(db)).resolves.toBeUndefined()
    } finally { db.close() }
  })

  test("adopts legacy tables without losing data and adds missing columns", async () => {
    const db = createClient({ url: ":memory:" })
    try {
      await db.execute("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
      await db.execute("INSERT INTO meta VALUES ('owner_user_id', 'existing-owner')")
      await db.execute(`CREATE TABLE collections (id TEXT PRIMARY KEY, name TEXT NOT NULL,
        name_key TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`)
      await db.execute("INSERT INTO collections VALUES ('trip', 'Trip', 'trip', 1, 1)")
      await migrateDatabase(db)
      const row = (await db.execute("SELECT * FROM collections")).rows[0]
      expect(row.name).toBe("Trip")
      expect(row.cover_file_name).toBeNull()
      expect((await db.execute("SELECT value FROM meta")).rows[0].value).toBe("existing-owner")
      await expect(db.execute("SELECT * FROM trash_files")).resolves.toBeDefined()
    } finally { db.close() }
  })

  test("refuses a newer schema and rolls back migration work on failure", async () => {
    const db = createClient({ url: ":memory:" })
    try {
      // A conflicting legacy object makes the first migration fail.
      await db.execute("CREATE TABLE meta (other TEXT)")
      await expect(migrateDatabase(db)).rejects.toThrow()
      expect((await db.execute("SELECT name FROM sqlite_master WHERE name = 'schema_migrations'")).rows).toHaveLength(0)
      await db.execute("DROP TABLE meta")
      await migrateDatabase(db)
      await db.execute(`INSERT INTO schema_migrations VALUES (${SCHEMA_VERSION + 1}, 'future', 1)`)
      await expect(migrateDatabase(db)).rejects.toThrow("newer")
      await expect(assertSchemaCurrent(db)).rejects.toThrow("migration required")
    } finally { db.close() }
  })
})
