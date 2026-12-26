/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import { cookieJar, cookieStoreMock, resetCookieJar } from "@/test/cookie-jar"

vi.mock("next/headers", () => ({
  cookies: async () => cookieStoreMock(),
}))

const IDLE_TIMEOUT_MS = 1000 * 60 * 60 * 24 * 2
const ABSOLUTE_TIMEOUT_MS = 1000 * 60 * 60 * 24 * 7

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-session-"))
  applyTestAuthEnv({
    NODE_ENV: "test",
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  applyTestAuthEnv({
    NODE_ENV: "test",
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
  resetCookieJar()
  const { getAuthDb } = await import("@/features/auth/server/db")
  const db = await getAuthDb()
  await db.execute("DELETE FROM sessions")
})

describe("session lifecycle", () => {
  test("returns null when no session cookie is present", async () => {
    const { getSession } = await import("@/features/auth/server/session")
    await expect(getSession()).resolves.toBeNull()
  })

  test("returns a synthetic session when the E2E bypass is enabled", async () => {
    process.env.E2E_AUTH_BYPASS = "1"
    const { getSession } = await import("@/features/auth/server/session")

    try {
      await expect(getSession()).resolves.toMatchObject({ idHash: "auth-bypass" })
    } finally {
      delete process.env.E2E_AUTH_BYPASS
    }
  })

  test("returns a synthetic session in development", async () => {
    const databaseUrl = `file:${path.join(tempDir, "auth.sqlite")}`
    applyTestAuthEnv({
      NODE_ENV: "development",
      TURSO_DATABASE_URL: databaseUrl,
    })
    const { getSession } = await import("@/features/auth/server/session")

    try {
      await expect(getSession()).resolves.toMatchObject({ idHash: "auth-bypass" })
    } finally {
      applyTestAuthEnv({
        NODE_ENV: "test",
        TURSO_DATABASE_URL: databaseUrl,
      })
    }
  })

  test("creates a session cookie and reads it back", async () => {
    const { createSession, getSession } = await import(
      "@/features/auth/server/session"
    )

    await createSession("Mozilla/5.0")
    expect(cookieJar.get("gallery_session")).toBeTruthy()

    const session = await getSession()
    expect(session?.idHash).toMatch(/^[a-f0-9]{64}$/)
    expect(session?.expiresAt).toBeGreaterThan(session?.createdAt ?? 0)
  })

  test("returns null for an unknown session id", async () => {
    cookieJar.set("gallery_session", "missing-session")
    const { getSession } = await import("@/features/auth/server/session")
    await expect(getSession()).resolves.toBeNull()
  })

  test("expires a session after the idle timeout", async () => {
    const { createSession, getSession } = await import(
      "@/features/auth/server/session"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createSession(null)
    const session = await getSession()
    const db = await getAuthDb()
    await db.execute({
      sql: "UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?",
      args: [Date.now() - IDLE_TIMEOUT_MS - 1, session!.idHash],
    })

    await expect(getSession()).resolves.toBeNull()
    const remaining = await db.execute("SELECT COUNT(*) AS count FROM sessions")
    expect(Number(remaining.rows[0]?.count)).toBe(0)
  })

  test("expires a session after the absolute timeout", async () => {
    const { createSession, getSession } = await import(
      "@/features/auth/server/session"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createSession(null)
    const session = await getSession()
    const db = await getAuthDb()
    await db.execute({
      sql: "UPDATE sessions SET created_at = ?, expires_at = ?, last_seen_at = ? WHERE id_hash = ?",
      args: [
        Date.now() - ABSOLUTE_TIMEOUT_MS - 1,
        Date.now() - 1,
        Date.now(),
        session!.idHash,
      ],
    })

    await expect(getSession()).resolves.toBeNull()
  })

  test("refreshes last_seen_at after five minutes of activity", async () => {
    const { createSession, getSession } = await import(
      "@/features/auth/server/session"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createSession(null)
    const session = await getSession()
    const staleSeen = Date.now() - 1000 * 60 * 6
    const db = await getAuthDb()
    await db.execute({
      sql: "UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?",
      args: [staleSeen, session!.idHash],
    })

    await expect(getSession()).resolves.toMatchObject({ idHash: session!.idHash })

    const row = await db.execute({
      sql: "SELECT last_seen_at FROM sessions WHERE id_hash = ?",
      args: [session!.idHash],
    })
    expect(Number(row.rows[0]?.last_seen_at)).toBeGreaterThan(staleSeen)
  })

  test("destroys the current session and clears the cookie", async () => {
    const { createSession, destroyCurrentSession, getSession } = await import(
      "@/features/auth/server/session"
    )

    await createSession(null)
    await destroyCurrentSession()

    expect(cookieJar.has("gallery_session")).toBe(false)
    await expect(getSession()).resolves.toBeNull()
  })

  test("destroys every session", async () => {
    const { createSession, destroyAllSessions, getSession } = await import(
      "@/features/auth/server/session"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createSession("one")
    const db = await getAuthDb()
    await db.execute({
      sql: "INSERT INTO sessions (id_hash, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?)",
      args: ["other", Date.now(), Date.now() + 1000, Date.now(), "two"],
    })

    await destroyAllSessions()
    const remaining = await db.execute("SELECT COUNT(*) AS count FROM sessions")
    expect(Number(remaining.rows[0]?.count)).toBe(0)
    await expect(getSession()).resolves.toBeNull()
  })

  test("counts stored passkeys", async () => {
    const { countPasskeys } = await import("@/features/auth/server/session")
    const { getAuthDb } = await import("@/features/auth/server/db")
    const db = await getAuthDb()

    await expect(countPasskeys()).resolves.toBe(0)
    await db.execute({
      sql: "INSERT INTO passkeys (id, public_key, counter, name, created_at) VALUES (?, ?, ?, ?, ?)",
      args: ["pk-1", "key", 0, "Mac", Date.now()],
    })
    await expect(countPasskeys()).resolves.toBe(1)
    await db.execute("DELETE FROM passkeys")
  })

  test("replaces this browser's session when signing in again", async () => {
    const { createSession } = await import("@/features/auth/server/session")
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createSession("Mac")
    await createSession("Mac")

    const db = await getAuthDb()
    const rows = await db.execute("SELECT id_hash FROM sessions")
    expect(rows.rows).toHaveLength(1)
  })

  test("clears out expired sessions when someone signs in", async () => {
    const { createSession } = await import("@/features/auth/server/session")
    const { getAuthDb } = await import("@/features/auth/server/db")
    const old = Date.now() - IDLE_TIMEOUT_MS - 1000
    const db = await getAuthDb()
    await db.execute({
      sql: "INSERT INTO sessions (id_hash, created_at, expires_at, last_seen_at) VALUES ('old', ?, ?, ?)",
      args: [old, Date.now() + 1000, old],
    })

    await createSession("Mac")
    const rows = await db.execute("SELECT 1 FROM sessions WHERE id_hash = 'old'")
    expect(rows.rows).toHaveLength(0)
  })
})
