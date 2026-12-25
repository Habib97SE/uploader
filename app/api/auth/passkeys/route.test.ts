/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { cookieJar, cookieStoreMock } from "@/test/cookie-jar"
import { createSoftwarePasskey } from "@/test/software-passkey"
import {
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
  function removeRequest(
    body: Record<string, unknown>,
    origin = "http://localhost:3000"
  ) {
    return new Request("http://localhost:3000/api/auth/passkeys", {
      method: "DELETE",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    })
  }

  async function setup() {
    const session = await import("@/features/auth/server/session")
    const { DELETE } = await import("@/app/api/auth/passkeys/route")
    const passkey = await createSoftwarePasskey()
    await insertPasskey({ id: "lost" })
    await insertPasskey({ id: "other" })
    async function ask(id: string) {
      const response = await DELETE(removeRequest({ id }))
      expect(response.status).toBe(403)
      return (await response.json()).options as { challenge: string }
    }
    return { ...session, DELETE, passkey, ask }
  }

  test("requires a session", async () => {
    const { DELETE, countPasskeys } = await setup()

    expect((await DELETE(removeRequest({ id: "lost" }))).status).toBe(401)
    await expect(countPasskeys()).resolves.toBe(3)
  })

  test("removes an approved passkey and signs out other devices only", async () => {
    const { DELETE, ask, passkey, ...session } = await setup()
    const { getAuthDb } = await import("@/features/auth/server/db")
    await session.createSession("Mac")
    const db = await getAuthDb()
    await db.execute({
      sql: "INSERT INTO sessions (id_hash, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?)",
      args: ["lost", Date.now(), Date.now() + 1000, Date.now(), "iPhone"],
    })

    const confirmation = passkey.approve(await ask("lost"))
    await expect(session.countPasskeys()).resolves.toBe(3)
    const response = await DELETE(removeRequest({ id: "lost", confirmation }))

    expect(response.status).toBe(200)
    await expect(session.countPasskeys()).resolves.toBe(2)
    await expect(session.getSession()).resolves.not.toBeNull()
    const sessions = await db.execute("SELECT id_hash FROM sessions")
    expect(sessions.rows).toHaveLength(1)
  })

  test("does not accept an approval given for another passkey", async () => {
    const { DELETE, ask, passkey, createSession, countPasskeys } = await setup()
    await createSession("Mac")

    const confirmation = passkey.approve(await ask("lost"))
    const response = await DELETE(removeRequest({ id: "other", confirmation }))

    expect(response.status).toBe(400)
    await expect(countPasskeys()).resolves.toBe(3)
  })

  test("does not accept an approval given in another session", async () => {
    const { DELETE, ask, passkey, createSession, countPasskeys } = await setup()
    await createSession("Mac")
    const confirmation = passkey.approve(await ask("lost"))
    const challengeCookie = cookieJar.get("gallery_challenge")!

    cookieJar.clear()
    await createSession("thief")
    cookieJar.set("gallery_challenge", challengeCookie)
    const response = await DELETE(removeRequest({ id: "lost", confirmation }))

    expect(response.status).toBe(400)
    await expect(countPasskeys()).resolves.toBe(3)
  })

  test("does not accept a sign-in signature as an approval", async () => {
    const { DELETE, passkey, createSession, countPasskeys } = await setup()
    const { createAuthenticationOptions } = await import(
      "@/features/auth/server/webauthn"
    )
    await createSession("Mac")
    const confirmation = passkey.approve(await createAuthenticationOptions())

    const response = await DELETE(removeRequest({ id: "lost", confirmation }))
    expect(response.status).toBe(400)
    await expect(countPasskeys()).resolves.toBe(3)
  })

  test("rejects a signature from a key that is not registered", async () => {
    const { DELETE, ask, passkey, createSession, countPasskeys } = await setup()
    const { getAuthDb } = await import("@/features/auth/server/db")
    const attacker = await createSoftwarePasskey()
    await (await getAuthDb()).execute({
      sql: "DELETE FROM passkeys WHERE id = ?",
      args: [attacker.id],
    })
    await createSession("Mac")

    const forged = {
      ...attacker.approve(await ask("lost")),
      id: passkey.id,
      rawId: passkey.id,
    }
    const response = await DELETE(
      removeRequest({ id: "lost", confirmation: forged })
    )
    expect(response.status).toBe(400)
    await expect(countPasskeys()).resolves.toBe(3)
  })

  test("keeps the last passkey", async () => {
    await insertPasskey({ id: "only" })
    const { DELETE } = await import("@/app/api/auth/passkeys/route")
    const { createSession } = await import("@/features/auth/server/session")

    await createSession("Mac")
    expect((await DELETE(removeRequest({ id: "only" }))).status).toBe(409)
  })

  test("rejects bad ids and foreign origins", async () => {
    const { DELETE, createSession } = await setup()

    await createSession("Mac")
    expect((await DELETE(removeRequest({}))).status).toBe(400)
    expect((await DELETE(removeRequest({ id: "missing" }))).status).toBe(404)
    expect(
      (await DELETE(removeRequest({ id: "lost" }, "https://evil.example")))
        .status
    ).toBe(400)
  })
})
