/** @vitest-environment node */
import { spawnSync } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { createClient } from "@libsql/client"
import { describe, expect, test } from "vitest"

const projectRoot = process.cwd()

function runMigration(url?: string, token?: string) {
  const env = { ...process.env }
  delete env.TURSO_DATABASE_URL
  delete env.TURSO_AUTH_TOKEN
  if (url !== undefined) env.TURSO_DATABASE_URL = url
  if (token !== undefined) env.TURSO_AUTH_TOKEN = token
  return spawnSync(process.execPath, ["scripts/migrate.mjs"], {
    cwd: projectRoot,
    env,
    encoding: "utf8",
    timeout: 10_000,
  })
}

describe("migration CLI configuration", () => {
  test("rejects Vercel's redacted URL placeholder with an actionable error", () => {
    const result = runMigration("[SENSITIVE]", "test-token-must-not-be-logged")
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("TURSO_DATABASE_URL contains a redacted placeholder")
    expect(result.stderr).toContain("GitHub environment secret")
    expect(result.stderr).not.toContain("test-token-must-not-be-logged")
    expect(result.stderr).not.toContain("at createClient")
  })

  test.each(["[SENSITIVE]", "[REDACTED]"])("rejects a masked authentication token (%s)", token => {
    const result = runMigration("libsql://private-database.turso.io", token)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("TURSO_AUTH_TOKEN contains a redacted placeholder")
    expect(result.stderr).not.toContain("private-database")
  })

  test("fails before connecting when GitHub secrets are missing", () => {
    const urlMissing = runMigration()
    expect(urlMissing.status).toBe(1)
    expect(urlMissing.stderr).toContain("TURSO_DATABASE_URL is required")
    const tokenMissing = runMigration("libsql://private-database.turso.io")
    expect(tokenMissing.status).toBe(1)
    expect(tokenMissing.stderr).toContain("TURSO_AUTH_TOKEN is required")
    expect(tokenMissing.stderr).not.toContain("private-database")
  })

  test("never logs malformed URLs or credentials from the SDK's error", () => {
    const result = runMigration("not-a-url-with-private-data", "private-token")
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("TURSO_DATABASE_URL is invalid")
    expect(result.stderr).not.toContain("private-data")
    expect(result.stderr).not.toContain("private-token")
  })

  test("still migrates a local database without a token and preserves its owner on rerun", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "gallery-migration-cli-"))
    const url = `file:${path.join(directory, "nested", "test.sqlite")}`
    try {
      const first = runMigration(url)
      expect(first.status, first.stderr).toBe(0)
      expect(first.stdout).toContain("Database schema is at version")
      const db = createClient({ url })
      try {
        const owner = await db.execute("SELECT value FROM meta WHERE key = 'owner_user_id'")
        const second = runMigration(url)
        expect(second.status, second.stderr).toBe(0)
        expect((await db.execute("SELECT value FROM meta WHERE key = 'owner_user_id'")).rows).toEqual(owner.rows)
      } finally { db.close() }
    } finally { await rm(directory, { recursive: true, force: true }) }
  })

  test("does not leak database paths when a migration fails", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "gallery-private-cli-"))
    const url = `file:${path.join(directory, "invalid.sqlite")}`
    const db = createClient({ url })
    try {
      await db.execute("CREATE TABLE meta (incompatible_column TEXT)")
      const result = runMigration(url)
      expect(result.status).toBe(1)
      expect(result.stderr).toContain("Database migration failed")
      expect(result.stderr).not.toContain(directory)
      expect(result.stderr).not.toContain("incompatible_column")
    } finally {
      db.close()
      await rm(directory, { recursive: true, force: true })
    }
  })
})
