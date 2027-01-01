import { randomBytes } from "node:crypto"
import type { Client, Transaction } from "@libsql/client"

async function addColumnIfMissing(
  db: Transaction,
  table: string,
  column: string,
  definition: string
) {
  const info = await db.execute(`PRAGMA table_info(${table})`)
  const exists = info.rows.some((row) => row.name === column)
  if (!exists) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

const migrations = [
  {
    version: 1,
    name: "existing-gallery-schema",
    async up(db: Transaction) {
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
          )`,
          `CREATE TABLE IF NOT EXISTS passkeys (
            id TEXT PRIMARY KEY,
            public_key TEXT NOT NULL,
            counter INTEGER NOT NULL,
            transports TEXT,
            device_type TEXT,
            backed_up INTEGER NOT NULL DEFAULT 0,
            name TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            last_used_at INTEGER
          )`,
          `CREATE TABLE IF NOT EXISTS sessions (
            id_hash TEXT PRIMARY KEY,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            last_seen_at INTEGER NOT NULL,
            user_agent TEXT
          )`,
          `CREATE TABLE IF NOT EXISTS recovery_codes (
            id TEXT PRIMARY KEY,
            code_hash TEXT NOT NULL,
            used_at INTEGER
          )`,
          `CREATE TABLE IF NOT EXISTS challenges (
            id TEXT PRIMARY KEY,
            kind TEXT NOT NULL,
            challenge TEXT NOT NULL,
            expires_at INTEGER NOT NULL
          )`,
          `CREATE TABLE IF NOT EXISTS auth_attempts (
            id TEXT PRIMARY KEY,
            ip TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            success INTEGER NOT NULL
          )`,
          `CREATE TABLE IF NOT EXISTS collections (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            name_key TEXT NOT NULL UNIQUE,
            cover_file_name TEXT,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
          )`,
          `CREATE TABLE IF NOT EXISTS collection_items (
            collection_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_id TEXT,
            added_at INTEGER NOT NULL,
            PRIMARY KEY (collection_id, file_name)
          )`,
          `CREATE INDEX IF NOT EXISTS collection_items_file_name
            ON collection_items (file_name)`,
          `CREATE TABLE IF NOT EXISTS file_shares (
            id TEXT PRIMARY KEY,
            token_hash TEXT NOT NULL UNIQUE,
            file_name TEXT NOT NULL,
            file_id TEXT,
            content_type TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER,
            revoked_at INTEGER,
            pin_hash TEXT,
            last_opened_at INTEGER,
            open_count INTEGER NOT NULL DEFAULT 0
          )`,
          `CREATE INDEX IF NOT EXISTS file_shares_file_name
            ON file_shares (file_name)`,
          `CREATE TABLE IF NOT EXISTS collection_shares (
            id TEXT PRIMARY KEY,
            token_hash TEXT NOT NULL UNIQUE,
            collection_id TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER,
            revoked_at INTEGER,
            pin_hash TEXT,
            last_opened_at INTEGER,
            open_count INTEGER NOT NULL DEFAULT 0
          )`,
          `CREATE INDEX IF NOT EXISTS collection_shares_collection_id
            ON collection_shares (collection_id)`,
          `CREATE TABLE IF NOT EXISTS file_share_accesses (
            id TEXT PRIMARY KEY,
            share_id TEXT NOT NULL,
            opened_at INTEGER NOT NULL,
            ip TEXT,
            user_agent TEXT
          )`,
          `CREATE INDEX IF NOT EXISTS file_share_accesses_share
            ON file_share_accesses (share_id, opened_at)`,
          `CREATE TABLE IF NOT EXISTS share_pin_attempts (
            id TEXT PRIMARY KEY,
            share_id TEXT NOT NULL,
            ip TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            success INTEGER NOT NULL
          )`,
          `CREATE INDEX IF NOT EXISTS share_pin_attempts_ip
            ON share_pin_attempts (ip, created_at)`,
        ]
      )

      await addColumnIfMissing(db, "collections", "cover_file_name", "TEXT")
      await addColumnIfMissing(db, "file_shares", "pin_hash", "TEXT")
      await addColumnIfMissing(db, "file_shares", "last_opened_at", "INTEGER")
      await addColumnIfMissing(
        db,
        "file_shares",
        "open_count",
        "INTEGER NOT NULL DEFAULT 0"
      )
    },
  },
  {
    version: 2,
    name: "trash-and-upload-sessions",
    async up(db: Transaction) {
      await db.batch([
        `CREATE TABLE trash_files (
          file_name TEXT PRIMARY KEY, file_id TEXT NOT NULL,
          content_type TEXT NOT NULL, content_length INTEGER NOT NULL,
          uploaded_at INTEGER NOT NULL, taken_at INTEGER NOT NULL,
          deleted_at INTEGER NOT NULL, purge_after INTEGER NOT NULL,
          state TEXT NOT NULL DEFAULT 'trashed' CHECK (state IN ('trashed', 'purging')),
          last_error TEXT
        )`,
        `CREATE INDEX trash_files_purge ON trash_files (purge_after)`,
        `CREATE TABLE upload_sessions (
          id TEXT PRIMARY KEY, file_id TEXT NOT NULL, object_key TEXT NOT NULL,
          fingerprint TEXT NOT NULL, size INTEGER NOT NULL, content_type TEXT NOT NULL,
          taken_at INTEGER NOT NULL, part_size INTEGER NOT NULL,
          created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
          state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'complete', 'cancelled'))
        )`,
        `CREATE INDEX upload_sessions_expiry ON upload_sessions (state, expires_at)`
      ])
    },
  },
]

export const SCHEMA_VERSION = migrations.at(-1)!.version

export async function assertSchemaCurrent(db: Client) {
  try {
    const result = await db.execute("SELECT MAX(version) AS version FROM schema_migrations")
    if (Number(result.rows[0]?.version) === SCHEMA_VERSION) return
  } catch {
    // Production requests never perform schema changes.
  }
  throw new Error("Database migration required. Run npm run db:migrate before deploying.")
}

export async function migrateDatabase(db: Client) {
  // A write transaction serializes concurrent migrators, including legacy adoption.
  const tx = await db.transaction("write")
  try {
    await tx.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL
    )`)
    const applied = await tx.execute("SELECT version FROM schema_migrations")
    const versions = new Set(applied.rows.map(row => Number(row.version)))
    if ([...versions].some(version => version > SCHEMA_VERSION)) {
      throw new Error("Database schema is newer than this application")
    }
    for (const migration of migrations) {
      if (versions.has(migration.version)) continue
      await migration.up(tx)
      await tx.execute({
        sql: "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
        args: [migration.version, migration.name, Date.now()],
      })
    }
    await tx.execute({
      sql: "INSERT OR IGNORE INTO meta (key, value) VALUES ('owner_user_id', ?)",
      args: [randomBytes(16).toString("base64url")],
    })
    await tx.commit()
  } finally {
    tx.close()
  }
}
