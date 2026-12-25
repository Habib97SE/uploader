/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { cookieStoreMock } from "@/test/cookie-jar"
import {
  ageSessions,
  createTempAuthDb,
  insertPasskey,
  removeTempAuthDb,
  resetAuthState,
} from "@/test/auth-harness"

vi.mock("next/headers", () => ({
  cookies: async () => cookieStoreMock(),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-passkeys-route-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
})

describe("GET /api/auth/passkeys", () => {
  test("returns 401 without a session", async () => {
    const { GET } = await import("@/app/api/auth/passkeys/route")
    const response = await GET()

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({
      error: "Sign in required",
    })
  })

  test("lists public passkey fields for a signed-in owner", async () => {
    await insertPasskey({ id: "pk-1", name: "Mac" })
    const { createSession } = await import("@/features/auth/server/session")
    const { GET } = await import("@/app/api/auth/passkeys/route")

    await createSession("Mac")
    const response = await GET()
    const payload = (await response.json()) as {
      passkeys: Array<Record<string, unknown>>
    }

    expect(response.status).toBe(200)
    expect(payload.passkeys).toHaveLength(1)
    expect(payload.passkeys[0]).toMatchObject({ id: "pk-1", name: "Mac" })
    expect(payload.passkeys[0]).not.toHaveProperty("publicKey")
  })
})

describe("DELETE /api/auth/passkeys", () => {
  function removeRequest(id: unknown, origin = "http://localhost:3000") {
    return new Request("http://localhost:3000/api/auth/passkeys", {
      method: "DELETE",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ id }),
    })
  }

  async function setup() {
    const session = await import("@/features/auth/server/session")
    const { DELETE } = await import("@/app/api/auth/passkeys/route")
    return { ...session, DELETE }
  }

  test("requires a session", async () => {
    await insertPasskey({ id: "pk-1" })
    await insertPasskey({ id: "pk-2" })
    const { DELETE, countPasskeys } = await setup()

    expect((await DELETE(removeRequest("pk-1"))).status).toBe(401)
    await expect(countPasskeys()).resolves.toBe(2)
  })

  test("requires a recent sign-in", async () => {
    await insertPasskey({ id: "pk-1" })
    await insertPasskey({ id: "pk-2" })
    const { DELETE, countPasskeys, createSession } = await setup()

    await createSession("Mac")
    await ageSessions()
    expect((await DELETE(removeRequest("pk-1"))).status).toBe(403)
    await expect(countPasskeys()).resolves.toBe(2)
  })

  test("removes a passkey and signs out other devices only", async () => {
    await insertPasskey({ id: "pk-1" })
    await insertPasskey({ id: "pk-2" })
    const { DELETE, countPasskeys, createSession, getSession } = await setup()
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createSession("Mac")
    const db = await getAuthDb()
    await db.execute({
      sql: "INSERT INTO sessions (id_hash, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?)",
      args: ["lost", Date.now(), Date.now() + 1000, Date.now(), "iPhone"],
    })

    expect((await DELETE(removeRequest("pk-1"))).status).toBe(200)
    await expect(countPasskeys()).resolves.toBe(1)
    await expect(getSession()).resolves.not.toBeNull()
    const sessions = await db.execute("SELECT id_hash FROM sessions")
    expect(sessions.rows).toHaveLength(1)
  })

  test("keeps the last passkey", async () => {
    await insertPasskey({ id: "pk-1" })
    const { DELETE, countPasskeys, createSession } = await setup()

    await createSession("Mac")
    expect((await DELETE(removeRequest("pk-1"))).status).toBe(409)
    await expect(countPasskeys()).resolves.toBe(1)
  })

  test("rejects bad ids and foreign origins", async () => {
    await insertPasskey({ id: "pk-1" })
    const { DELETE, createSession } = await setup()

    await createSession("Mac")
    expect((await DELETE(removeRequest(undefined))).status).toBe(400)
    expect((await DELETE(removeRequest("missing"))).status).toBe(404)
    expect(
      (await DELETE(removeRequest("pk-1", "https://evil.example"))).status
    ).toBe(400)
  })
})
