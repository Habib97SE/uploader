import "server-only"

import { mkdir } from "node:fs/promises"
import path from "node:path"

import { createClient, type Client } from "@libsql/client"

import { getAuthConfig } from "@/features/auth/server/config"
import { assertSchemaCurrent, migrateDatabase } from "@/database/migrations"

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
    ready = (process.env.NODE_ENV === "production"
      ? assertSchemaCurrent(client)
      : migrateDatabase(client)).catch((error) => {
        ready = null
        throw error
      })
  }

  await ready
  return client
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
