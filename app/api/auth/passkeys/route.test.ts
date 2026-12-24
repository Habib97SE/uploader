/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { cookieStoreMock } from "@/test/cookie-jar"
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
