/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { cookieStoreMock } from "@/test/cookie-jar"
import {
  createTempAuthDb,
  removeTempAuthDb,
  resetAuthState,
} from "@/test/auth-harness"

vi.mock("next/headers", () => ({
  cookies: async () => cookieStoreMock(),
}))

const DAY = 1000 * 60 * 60 * 24
let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-sessions-route-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
})

async function insertSession(id: string, lastSeenAt = Date.now()) {
  const { getAuthDb } = await import("@/features/auth/server/db")
  const db = await getAuthDb()
  await db.execute({
    sql: "INSERT INTO sessions (id_hash, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?)",
    args: [id, lastSeenAt, lastSeenAt + 7 * DAY, lastSeenAt, "iPhone"],
  })
}

function removeRequest(id: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/auth/sessions", {
    method: "DELETE",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ id }),
  })
}

describe("/api/auth/sessions", () => {
  test("requires a session to list or sign out", async () => {
    await insertSession("other")
    const { DELETE, GET } = await import("@/app/api/auth/sessions/route")

    expect((await GET()).status).toBe(401)
    expect((await DELETE(removeRequest("other"))).status).toBe(401)
  })

  test("lists working sessions and marks the current one", async () => {
    const { createSession } = await import("@/features/auth/server/session")
    const { GET } = await import("@/app/api/auth/sessions/route")

    await createSession("Macintosh")
    await insertSession("other", Date.now() - 1000)
    await insertSession("expired", Date.now() - 3 * DAY)

    const { sessions } = await (await GET()).json()
    expect(sessions).toEqual([
      expect.objectContaining({ name: "Mac", current: true }),
      expect.objectContaining({ id: "other", name: "iPhone", current: false }),
    ])
  })

  test("signs out one device and leaves the rest", async () => {
    const { createSession, getSession } = await import(
      "@/features/auth/server/session"
    )
    const { DELETE } = await import("@/app/api/auth/sessions/route")

    await createSession("Mac")
    await insertSession("other")

    expect((await DELETE(removeRequest("other"))).status).toBe(200)
    expect((await DELETE(removeRequest("other"))).status).toBe(404)
    expect((await DELETE(removeRequest(undefined))).status).toBe(400)
    expect(
      (await DELETE(removeRequest("other", "https://evil.example"))).status
    ).toBe(400)
    await expect(getSession()).resolves.not.toBeNull()
  })
})
