/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { cookieStoreMock } from "@/test/cookie-jar"
import {
  createTempAuthDb,
  removeTempAuthDb,
  resetAuthState,
} from "@/test/auth-harness"

const verifyRegistrationResponse = vi.fn()

vi.mock("next/headers", () => ({
  cookies: async () => cookieStoreMock(),
}))

vi.mock("@simplewebauthn/server", () => ({
  generateRegistrationOptions: async () => ({ challenge: "reg-challenge" }),
  generateAuthenticationOptions: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
  verifyRegistrationResponse: (...args: unknown[]) =>
    verifyRegistrationResponse(...args),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-register-verify-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
  verifyRegistrationResponse.mockReset()
})

function verifyRequest(
  body: unknown = { id: "cred-1", response: { transports: ["internal"] } },
  origin = "http://localhost:3000"
) {
  return new Request("http://localhost:3000/api/auth/register/verify", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)",
    },
    body: JSON.stringify(body),
  })
}

describe("POST /api/auth/register/verify", () => {
  test("saves the first passkey and returns recovery codes", async () => {
    const { grantSetupAccess, createRegistrationOptions } = await import(
      "@/features/auth/server/webauthn"
    )
    const { POST } = await import("@/app/api/auth/register/verify/route")

    verifyRegistrationResponse.mockResolvedValue({
      verified: true,
      registrationInfo: {
        credential: {
          id: "cred-1",
          publicKey: new Uint8Array([1, 2, 3]),
          counter: 0,
          transports: ["internal"],
        },
        credentialDeviceType: "singleDevice",
        credentialBackedUp: false,
      },
    })

    await grantSetupAccess("test-setup-secret")
    await createRegistrationOptions()
    const response = await POST(verifyRequest())
    const payload = (await response.json()) as {
      ok: boolean
      recoveryCodes: string[] | null
    }

    expect(response.status).toBe(200)
    expect(payload.ok).toBe(true)
    expect(payload.recoveryCodes).toHaveLength(8)
  })

  test("rejects a passkey that fails verification", async () => {
    const { grantSetupAccess, createRegistrationOptions } = await import(
      "@/features/auth/server/webauthn"
    )
    const { POST } = await import("@/app/api/auth/register/verify/route")

    verifyRegistrationResponse.mockResolvedValue({ verified: false })
    await grantSetupAccess("test-setup-secret")
    await createRegistrationOptions()

    const response = await POST(verifyRequest())
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: "Could not verify that passkey",
    })
  })

  test("rejects an expired registration", async () => {
    const { grantSetupAccess, createRegistrationOptions } = await import(
      "@/features/auth/server/webauthn"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")
    const { POST } = await import("@/app/api/auth/register/verify/route")

    await grantSetupAccess("test-setup-secret")
    await createRegistrationOptions()
    const db = await getAuthDb()
    await db.execute({
      sql: "UPDATE challenges SET expires_at = ? WHERE kind = 'registration:first'",
      args: [Date.now() - 1],
    })

    const response = await POST(verifyRequest())
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: "Registration expired. Try again.",
    })
  })

  test("rejects a foreign origin", async () => {
    const { POST } = await import("@/app/api/auth/register/verify/route")
    const response = await POST(verifyRequest({}, "https://evil.example"))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })

  test("returns 429 when the IP is locked out", async () => {
    const { recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )
    const { POST } = await import("@/app/api/auth/register/verify/route")

    for (let index = 0; index < 8; index += 1) {
      await recordAuthAttempt("local", false)
    }

    const response = await POST(verifyRequest())
    expect(response.status).toBe(429)
    await expect(response.json()).resolves.toEqual({
      error: "Too many sign-in attempts. Try again later.",
    })
  })
})
