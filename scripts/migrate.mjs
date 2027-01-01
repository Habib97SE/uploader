import { mkdir } from "node:fs/promises"
import path from "node:path"
import { createClient } from "@libsql/client"
import { migrateDatabase, SCHEMA_VERSION } from "../database/migrations.ts"

class MigrationConfigurationError extends Error {}

function requiredValue(name) {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new MigrationConfigurationError(`${name} is required. In CI, set it as a GitHub environment secret for this deployment.`)
  }
  if (["[SENSITIVE]", "[REDACTED]"].includes(value.toUpperCase())) {
    throw new MigrationConfigurationError(`${name} contains a redacted placeholder, not a usable value. Supply the real value through a GitHub environment secret; Vercel pull cannot retrieve this secret.`)
  }
  return value
}

async function main() {
  let db
  let creatingClient = false
  try {
    const url = requiredValue("TURSO_DATABASE_URL")
    const local = url.startsWith("file:") || url === ":memory:"
    const authToken = local ? undefined : requiredValue("TURSO_AUTH_TOKEN")
    if (url.startsWith("file:")) {
      await mkdir(path.dirname(path.resolve(url.slice(5))), { recursive: true })
    }
    creatingClient = true
    db = createClient({ url, authToken })
    creatingClient = false
    await migrateDatabase(db)
    console.log(`Database schema is at version ${SCHEMA_VERSION}`)
  } catch (error) {
    // libSQL errors can contain the connection URL. Never print the raw error.
    if (error instanceof MigrationConfigurationError) {
      console.error(error.message)
    } else if (creatingClient) {
      console.error("TURSO_DATABASE_URL is invalid. Supply a database URL such as libsql://your-database.turso.io, or file: for local development.")
    } else {
      console.error("Database migration failed. Check database access, credentials, and schema compatibility.")
    }
    process.exitCode = 1
  } finally {
    db?.close()
  }
}

await main()
