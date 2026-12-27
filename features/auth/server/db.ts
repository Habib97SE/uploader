import "server-only"

import { mkdir } from "node:fs/promises"
import path from "node:path"

import { createClient, type Client } from "@libsql/client"

import { getAuthConfig } from "@/features/auth/server/config"
import { randomId } from "@/features/auth/server/crypto"

let client: Client | null = null
let ready: Promise<void> | null = null

async function ensureLocalDirectory(databaseUrl: string) {
  if (!databaseUrl.startsWith("file:")) return
  const filePath = databaseUrl.slice("file:".length)
  await mkdir(path.dirname(path.resolve(filePath)), { recursive: true })
}

export async function getAuthDb() {
  if (!client) {
    const config = getAuthConfig()
    await ensureLocalDirectory(config.databaseUrl)
    client = createClient({
      url: config.databaseUrl,
      authToken: config.databaseToken,
    })
  }

  if (!ready) {
    ready = migrate(client)
  }

  await ready
  return client
}

async function addColumnIfMissing(
  db: Client,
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

async function migrate(db: Client) {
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
    ],
    "write"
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

  const owner = await db.execute({
    sql: "SELECT value FROM meta WHERE key = ?",
    args: ["owner_user_id"],
  })

  if (owner.rows.length === 0) {
    await db.execute({
      sql: "INSERT INTO meta (key, value) VALUES (?, ?)",
      args: ["owner_user_id", randomId(16)],
    })
  }
}

export async function getOwnerUserId() {
  const db = await getAuthDb()
  const result = await db.execute({
    sql: "SELECT value FROM meta WHERE key = ?",
    args: ["owner_user_id"],
  })
  const value = result.rows[0]?.value
  if (typeof value !== "string" || !value) {
    throw new Error("Owner account is not initialized")
  }
  return value
}
