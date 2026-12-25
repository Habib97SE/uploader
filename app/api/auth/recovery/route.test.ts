/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { cookieStoreMock } from "@/test/cookie-jar"
import {
  ageSessions,
  createTempAuthDb,
  removeTempAuthDb,
  resetAuthState,
} from "@/test/auth-harness"

vi.mock("next/headers", () => ({
  cookies: async () => cookieStoreMock(),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-recovery-route-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
})

function recoveryRequest(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/auth/recovery", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)",
    },
    body: JSON.stringify(body),
  })
}

describe("POST /api/auth/recovery", () => {
  test("signs in with a valid unused recovery code", async () => {
    const { replaceRecoveryCodes } = await import(
      "@/features/auth/server/webauthn"
    )
    const { getSession } = await import("@/features/auth/server/session")
    const { POST } = await import("@/app/api/auth/recovery/route")

    const codes = await replaceRecoveryCodes()
    const response = await POST(recoveryRequest({ code: codes[0] }))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
    await expect(getSession()).resolves.not.toBeNull()
  })

  test("rejects reused and invalid recovery codes", async () => {
    const { replaceRecoveryCodes } = await import(
      "@/features/auth/server/webauthn"
    )
    const { POST } = await import("@/app/api/auth/recovery/route")
    const codes = await replaceRecoveryCodes()

    const first = await POST(recoveryRequest({ code: codes[0] }))
    expect(first.status).toBe(200)

    const reused = await POST(recoveryRequest({ code: codes[0] }))
    expect(reused.status).toBe(401)
    await expect(reused.json()).resolves.toEqual({
      error: "Invalid recovery code",
    })

    const invalid = await POST(recoveryRequest({ code: "ZZZZ-ZZZZ-ZZZZ" }))
    expect(invalid.status).toBe(401)
    await expect(invalid.json()).resolves.toEqual({
      error: "Invalid recovery code",
    })
  })

  test("requires a session before rotating recovery codes", async () => {
    const { POST } = await import("@/app/api/auth/recovery/route")

    const response = await POST(recoveryRequest({ rotate: true }))

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({
      error: "Sign in required",
    })
  })

  test("rotates recovery codes for a signed-in owner", async () => {
    const { createSession } = await import("@/features/auth/server/session")
    const { POST } = await import("@/app/api/auth/recovery/route")

    await createSession("Mac")
    const response = await POST(recoveryRequest({ rotate: true }))
    const payload = (await response.json()) as {
      ok: boolean
      recoveryCodes: string[]
    }

    expect(response.status).toBe(200)
    expect(payload.ok).toBe(true)
    expect(payload.recoveryCodes).toHaveLength(8)
  })

  test("needs a recent sign-in to rotate recovery codes", async () => {
    const { createSession } = await import("@/features/auth/server/session")
    const { POST } = await import("@/app/api/auth/recovery/route")

    await createSession("Mac")
    await ageSessions()
    const response = await POST(recoveryRequest({ rotate: true }))

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({
      code: "reauth_required",
    })
  })

  test("does not count foreign-origin requests as failed attempts", async () => {
    const { getAuthDb } = await import("@/features/auth/server/db")
    const { POST } = await import("@/app/api/auth/recovery/route")

    await POST(recoveryRequest({ code: "x" }, "https://evil.example"))

    const db = await getAuthDb()
    const attempts = await db.execute("SELECT id FROM auth_attempts")
    expect(attempts.rows).toHaveLength(0)
  })
})
