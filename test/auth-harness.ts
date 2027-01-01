import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import { applyTestAuthEnv } from "@/test/auth-env"
import { resetCookieJar } from "@/test/cookie-jar"

export async function createTempAuthDb(prefix: string) {
  const tempDir = await mkdtemp(path.join(tmpdir(), prefix))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
  return tempDir
}

export async function removeTempAuthDb(tempDir: string) {
  await rm(tempDir, { recursive: true, force: true })
}

export async function resetAuthState() {
  resetCookieJar()
  const { getAuthDb } = await import("@/features/auth/server/db")
  const db = await getAuthDb()
  await db.batch(
    [
      "DELETE FROM sessions",
      "DELETE FROM passkeys",
      "DELETE FROM recovery_codes",
      "DELETE FROM challenges",
      "DELETE FROM auth_attempts",
      "DELETE FROM collection_items",
      "DELETE FROM collections",
      "DELETE FROM file_share_accesses",
      "DELETE FROM share_pin_attempts",
      "DELETE FROM file_shares",
      "DELETE FROM collection_shares",
      "DELETE FROM trash_files",
      "DELETE FROM upload_sessions",
    ],
    "write"
  )
}

export async function insertPasskey(
  overrides: {
    id?: string
    name?: string
    publicKey?: string
    counter?: number
  } = {}
) {
  const { getAuthDb } = await import("@/features/auth/server/db")
  const db = await getAuthDb()
  const id = overrides.id ?? "passkey-1"
  await db.execute({
    sql: "INSERT INTO passkeys (id, public_key, counter, transports, name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    args: [
      id,
      overrides.publicKey ?? Buffer.from("public-key").toString("base64url"),
      overrides.counter ?? 0,
      JSON.stringify(["internal"]),
      overrides.name ?? "Mac",
      Date.now(),
    ],
  })
  return id
}
