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

vi.mock("@simplewebauthn/server", () => ({
  generateRegistrationOptions: async () => ({ challenge: "reg-challenge" }),
  generateAuthenticationOptions: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
  verifyRegistrationResponse: vi.fn(),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-register-options-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
})

function optionsRequest(origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/auth/register/options", {
    method: "POST",
    headers: { origin },
  })
}

describe("POST /api/auth/register/options", () => {
  test("locks first-passkey registration until setup is granted", async () => {
    const { POST } = await import("@/app/api/auth/register/options/route")
    const response = await POST(optionsRequest())

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: "Setup is locked" })
  })

  test("returns registration options after setup access", async () => {
    const { grantSetupAccess } = await import("@/features/auth/server/webauthn")
    const { POST } = await import("@/app/api/auth/register/options/route")

    await grantSetupAccess("test-setup-secret")
    const response = await POST(optionsRequest())

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      challenge: "reg-challenge",
    })
  })

  test("returns 401 when adding another passkey without a session", async () => {
    await insertPasskey()
    const { POST } = await import("@/app/api/auth/register/options/route")
    const response = await POST(optionsRequest())

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({
      error: "Sign in required",
    })
  })

  test("rejects a foreign origin", async () => {
    const { POST } = await import("@/app/api/auth/register/options/route")
    const response = await POST(optionsRequest("https://evil.example"))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })

  test("returns 429 when the IP is locked out", async () => {
    const { recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )
    const { POST } = await import("@/app/api/auth/register/options/route")

    for (let index = 0; index < 8; index += 1) {
      await recordAuthAttempt("local", false)
    }

    const response = await POST(optionsRequest())
    expect(response.status).toBe(429)
    await expect(response.json()).resolves.toEqual({
      error: "Too many sign-in attempts. Try again later.",
    })
  })
})
