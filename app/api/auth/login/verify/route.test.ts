/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import {
  createTempAuthDb,
  removeTempAuthDb,
  resetAuthState,
} from "@/test/auth-harness"

const verifyAuthentication = vi.fn()

vi.mock("@/features/auth/server/webauthn", () => ({
  verifyAuthentication: (...args: unknown[]) => verifyAuthentication(...args),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-login-verify-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
  verifyAuthentication.mockReset()
})

function verifyRequest(ip = "203.0.113.44") {
  return new Request("http://localhost:3000/api/auth/login/verify", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
      "x-forwarded-for": ip,
      "user-agent": "Mozilla/5.0",
    },
    body: JSON.stringify({ id: "passkey-1" }),
  })
}

describe("POST /api/auth/login/verify", () => {
  test("records a failed attempt when passkey verification fails", async () => {
    verifyAuthentication.mockRejectedValue(
      new Error("Could not verify that passkey")
    )
    const { POST } = await import("@/app/api/auth/login/verify/route")
    const { getAuthDb } = await import("@/features/auth/server/db")

    const response = await POST(verifyRequest())

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({
      error: "Could not verify that passkey",
    })

    const db = await getAuthDb()
    const attempts = await db.execute(
      "SELECT success FROM auth_attempts WHERE ip = '203.0.113.44'"
    )
    expect(attempts.rows).toHaveLength(1)
    expect(Number(attempts.rows[0]?.success)).toBe(0)
  })

  test("returns 429 when the IP is locked out", async () => {
    const { recordAuthAttempt } = await import(
      "@/features/auth/server/rate-limit"
    )
    const { POST } = await import("@/app/api/auth/login/verify/route")

    for (let index = 0; index < 8; index += 1) {
      await recordAuthAttempt("203.0.113.44", false)
    }

    const response = await POST(verifyRequest())

    expect(response.status).toBe(429)
    await expect(response.json()).resolves.toEqual({
      error: "Too many sign-in attempts. Try again later.",
    })
    expect(verifyAuthentication).not.toHaveBeenCalled()
  })

  test("records a successful attempt after a verified passkey", async () => {
    verifyAuthentication.mockResolvedValue(undefined)
    const { POST } = await import("@/app/api/auth/login/verify/route")
    const { getAuthDb } = await import("@/features/auth/server/db")

    const response = await POST(verifyRequest())

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })

    const db = await getAuthDb()
    const attempts = await db.execute(
      "SELECT success FROM auth_attempts WHERE ip = '203.0.113.44'"
    )
    expect(Number(attempts.rows[0]?.success)).toBe(1)
  })
})
