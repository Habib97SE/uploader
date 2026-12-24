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
  generateAuthenticationOptions: async () => ({ challenge: "auth-challenge" }),
  generateRegistrationOptions: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
  verifyRegistrationResponse: vi.fn(),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-login-options-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
})

function optionsRequest(origin = "http://localhost:3000", ip = "203.0.113.55") {
  return new Request("http://localhost:3000/api/auth/login/options", {
    method: "POST",
    headers: {
      origin,
      "x-forwarded-for": ip,
    },
  })
}

describe("POST /api/auth/login/options", () => {
  test("returns authentication options after setup", async () => {
    await insertPasskey()
    const { POST } = await import("@/app/api/auth/login/options/route")

    const response = await POST(optionsRequest())
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      challenge: "auth-challenge",
    })
  })

  test("rejects sign-in before the gallery is set up", async () => {
    const { POST } = await import("@/app/api/auth/login/options/route")
    const response = await POST(optionsRequest())

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: "This gallery is not set up yet",
    })
  })

  test("returns 429 when the IP is locked out", async () => {
    await insertPasskey()
    const { recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )
    const { POST } = await import("@/app/api/auth/login/options/route")

    for (let index = 0; index < 8; index += 1) {
      await recordAuthAttempt("203.0.113.55", false)
    }

    const response = await POST(optionsRequest())
    expect(response.status).toBe(429)
    await expect(response.json()).resolves.toEqual({
      error: "Too many sign-in attempts. Try again later.",
    })
  })

  test("rejects a foreign origin", async () => {
    const { POST } = await import("@/app/api/auth/login/options/route")
    const response = await POST(optionsRequest("https://evil.example"))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })
})
