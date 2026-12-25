/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { cookieJar, cookieStoreMock } from "@/test/cookie-jar"
import {
  createTempAuthDb,
  removeTempAuthDb,
  resetAuthState,
} from "@/test/auth-harness"

vi.mock("next/headers", () => ({
  cookies: async () => cookieStoreMock(),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-logout-route-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
})

function logoutRequest(body: unknown = {}, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/auth/logout", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
    },
    body: JSON.stringify(body),
  })
}

describe("POST /api/auth/logout", () => {
  test("clears the current session", async () => {
    const { createSession, getSession } = await import(
      "@/features/auth/server/session"
    )
    const { POST } = await import("@/app/api/auth/logout/route")

    await createSession("Mac")
    const response = await POST(logoutRequest())

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
    expect(cookieJar.has("gallery_session")).toBe(false)
    await expect(getSession()).resolves.toBeNull()
  })

  test("can sign out every device", async () => {
    const { createSession } = await import("@/features/auth/server/session")
    const { getAuthDb } = await import("@/features/auth/server/db")
    const { POST } = await import("@/app/api/auth/logout/route")

    await createSession("Mac")
    const db = await getAuthDb()
    await db.execute({
      sql: "INSERT INTO sessions (id_hash, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?)",
      args: ["other", Date.now(), Date.now() + 1000, Date.now(), "iPhone"],
    })

    const response = await POST(logoutRequest({ all: true }))
    expect(response.status).toBe(200)

    const remaining = await db.execute("SELECT COUNT(*) AS count FROM sessions")
    expect(Number(remaining.rows[0]?.count)).toBe(0)
  })

  test("rejects a foreign origin", async () => {
    const { POST } = await import("@/app/api/auth/logout/route")
    const response = await POST(logoutRequest({}, "https://evil.example"))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })

  test("does not let an anonymous caller sign out every device", async () => {
    const { createSession } = await import("@/features/auth/server/session")
    const { getAuthDb } = await import("@/features/auth/server/db")
    const { POST } = await import("@/app/api/auth/logout/route")

    await createSession("Mac")
    cookieJar.clear()

    const response = await POST(logoutRequest({ all: true }))
    expect(response.status).toBe(401)

    const db = await getAuthDb()
    const remaining = await db.execute("SELECT COUNT(*) AS count FROM sessions")
    expect(Number(remaining.rows[0]?.count)).toBe(1)
  })
})
