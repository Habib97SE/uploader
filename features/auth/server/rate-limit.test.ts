/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"

const WINDOW_MS = 1000 * 60 * 15
const MAX_FAILURES = 8

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-rate-limit-"))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  const { getAuthDb } = await import("@/features/auth/server/db")
  const db = await getAuthDb()
  await db.execute("DELETE FROM auth_attempts")
})

describe("auth rate limit", () => {
  test("allows sign-in while failures stay under the lockout threshold", async () => {
    const { assertAuthAllowed, recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )

    for (let index = 0; index < MAX_FAILURES - 1; index += 1) {
      await recordAuthAttempt("203.0.113.10", false)
    }

    await expect(assertAuthAllowed("203.0.113.10")).resolves.toBeUndefined()
  })

  test("locks an IP after eight failed attempts", async () => {
    const { assertAuthAllowed, recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )

    for (let index = 0; index < MAX_FAILURES; index += 1) {
      await recordAuthAttempt("203.0.113.10", false)
    }

    await expect(assertAuthAllowed("203.0.113.10")).rejects.toThrow(
      "Too many sign-in attempts. Try again later."
    )
  })

  test("does not count successful attempts toward lockout", async () => {
    const { assertAuthAllowed, recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )

    for (let index = 0; index < MAX_FAILURES; index += 1) {
      await recordAuthAttempt("203.0.113.10", true)
    }

    await expect(assertAuthAllowed("203.0.113.10")).resolves.toBeUndefined()
  })

  test("tracks lockouts separately per IP", async () => {
    const { assertAuthAllowed, recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )

    for (let index = 0; index < MAX_FAILURES; index += 1) {
      await recordAuthAttempt("203.0.113.10", false)
    }

    await expect(assertAuthAllowed("198.51.100.20")).resolves.toBeUndefined()
  })

  test("forgets failures after the fifteen-minute window", async () => {
    const { assertAuthAllowed, recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")
    const db = await getAuthDb()

    for (let index = 0; index < MAX_FAILURES; index += 1) {
      await recordAuthAttempt("203.0.113.10", false)
    }

    await db.execute({
      sql: "UPDATE auth_attempts SET created_at = ?",
      args: [Date.now() - WINDOW_MS - 1],
    })

    await expect(assertAuthAllowed("203.0.113.10")).resolves.toBeUndefined()
    const remaining = await db.execute(
      "SELECT COUNT(*) AS count FROM auth_attempts"
    )
    expect(Number(remaining.rows[0]?.count)).toBe(0)
  })
})
