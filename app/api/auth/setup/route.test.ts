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
  tempDir = await createTempAuthDb("uploader-setup-route-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
})

function setupRequest(
  body: unknown,
  origin = "http://localhost:3000",
  ip = "203.0.113.10"
) {
  return new Request("http://localhost:3000/api/auth/setup", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  })
}

describe("POST /api/auth/setup", () => {
  test("grants setup access for the correct secret", async () => {
    const { POST } = await import("@/app/api/auth/setup/route")
    const { hasSetupAccess } = await import("@/features/auth/server/webauthn")

    const response = await POST(setupRequest({ secret: "test-setup-secret" }))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
    await expect(hasSetupAccess()).resolves.toBe(true)
  })

  test("rejects a wrong setup secret", async () => {
    const { POST } = await import("@/app/api/auth/setup/route")

    const response = await POST(setupRequest({ secret: "nope" }))

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({
      error: "Setup secret is incorrect",
    })
  })

  test("rejects setup after a passkey already exists", async () => {
    await insertPasskey()
    const { POST } = await import("@/app/api/auth/setup/route")

    const response = await POST(setupRequest({ secret: "test-setup-secret" }))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: "This gallery is already set up",
    })
  })

  test("returns 429 after too many failed attempts", async () => {
    const { POST } = await import("@/app/api/auth/setup/route")

    for (let index = 0; index < 8; index += 1) {
      const failed = await POST(setupRequest({ secret: "nope" }))
      expect(failed.status).toBe(401)
    }

    const locked = await POST(setupRequest({ secret: "test-setup-secret" }))
    expect(locked.status).toBe(429)
    await expect(locked.json()).resolves.toEqual({
      error: "Too many sign-in attempts. Try again later.",
    })
  })

  test("rejects a foreign origin", async () => {
    const { POST } = await import("@/app/api/auth/setup/route")

    const response = await POST(
      setupRequest({ secret: "test-setup-secret" }, "https://evil.example")
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })
})
