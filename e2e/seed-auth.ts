import { randomBytes, scryptSync } from "node:crypto"
import path from "node:path"

import { createClient } from "@libsql/client"

import { E2E_RECOVERY_CODE } from "./helpers"

const LOGIN_DB = path.join(process.cwd(), ".data", "e2e-login.sqlite")

function hashSecret(value: string) {
  const salt = randomBytes(16)
  const hash = scryptSync(value, salt, 32)
  return `${salt.toString("base64url")}:${hash.toString("base64url")}`
}

export async function seedLoginDatabase() {
  const db = createClient({ url: `file:${LOGIN_DB}` })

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
    ],
    "write"
  )

  await db.execute({
    sql: "INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)",
    args: ["owner_user_id", "e2e-owner"],
  })
  try {
    await db.execute("DELETE FROM file_share_accesses")
    await db.execute("DELETE FROM share_pin_attempts")
    await db.execute("DELETE FROM file_shares")
    await db.execute("DELETE FROM collection_shares")
  } catch {
    // The app creates this table on first request.
  }
  await db.execute("DELETE FROM sessions")
  await db.execute("DELETE FROM passkeys")
  await db.execute("DELETE FROM recovery_codes")
  await db.execute("DELETE FROM challenges")
  await db.execute("DELETE FROM auth_attempts")
  await db.execute({
    sql: "INSERT INTO passkeys (id, public_key, counter, transports, name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    args: [
      "e2e-passkey",
      Buffer.from("public-key").toString("base64url"),
      0,
      JSON.stringify(["internal"]),
      "Mac",
      Date.now(),
    ],
  })
  await db.execute({
    sql: "INSERT INTO recovery_codes (id, code_hash) VALUES (?, ?)",
    args: [
      "e2e-recovery",
      hashSecret(E2E_RECOVERY_CODE.replace(/[^A-Z0-9]/g, "")),
    ],
  })
}
