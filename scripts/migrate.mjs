import { mkdir } from "node:fs/promises"
import path from "node:path"
import { createClient } from "@libsql/client"
import { migrateDatabase, SCHEMA_VERSION } from "../database/migrations.ts"

const url = process.env.TURSO_DATABASE_URL?.trim()
if (!url) throw new Error("TURSO_DATABASE_URL is required")
if (url.startsWith("file:")) await mkdir(path.dirname(path.resolve(url.slice(5))), { recursive: true })
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined })
try {
  await migrateDatabase(db)
  console.log(`Database schema is at version ${SCHEMA_VERSION}`)
} finally { db.close() }
