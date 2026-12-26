/** @vitest-environment node */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest"

import { cookieJar, cookieStoreMock } from "@/test/cookie-jar"
import {
  createTempAuthDb,
  insertPasskey,
  removeTempAuthDb,
  resetAuthState,
} from "@/test/auth-harness"

const generateRegistrationOptions = vi.fn()
const generateAuthenticationOptions = vi.fn()
const verifyRegistrationResponse = vi.fn()
const verifyAuthenticationResponse = vi.fn()

vi.mock("next/headers", () => ({
  cookies: async () => cookieStoreMock(),
}))

vi.mock("@simplewebauthn/server", () => ({
  generateRegistrationOptions: (...args: unknown[]) =>
    generateRegistrationOptions(...args),
  generateAuthenticationOptions: (...args: unknown[]) =>
    generateAuthenticationOptions(...args),
  verifyRegistrationResponse: (...args: unknown[]) =>
    verifyRegistrationResponse(...args),
  verifyAuthenticationResponse: (...args: unknown[]) =>
    verifyAuthenticationResponse(...args),
}))

let tempDir = ""

// verifyAuthenticationResponse is mocked, so only the challenge is checked here.
const approval = { id: "passkey-1" } as never

beforeAll(async () => {
  tempDir = await createTempAuthDb("uploader-webauthn-")
})

afterAll(async () => {
  await removeTempAuthDb(tempDir)
})

beforeEach(async () => {
  await resetAuthState()
  generateRegistrationOptions.mockReset()
  generateAuthenticationOptions.mockReset()
  verifyRegistrationResponse.mockReset()
  verifyAuthenticationResponse.mockReset()
  generateRegistrationOptions.mockResolvedValue({ challenge: "reg-challenge" })
  generateAuthenticationOptions.mockResolvedValue({
    challenge: "auth-challenge",
  })
  verifyAuthenticationResponse.mockResolvedValue({
    verified: true,
    authenticationInfo: { newCounter: 1 },
  })
})

describe("setup access", () => {
  test("rejects a wrong setup secret and leaves setup locked", async () => {
    const { grantSetupAccess, hasSetupAccess } = await import(
      "@/features/auth/server/webauthn"
    )

    await expect(grantSetupAccess("wrong-secret")).resolves.toBe(false)
    await expect(hasSetupAccess()).resolves.toBe(false)
  })

  test("grants setup access for the configured secret", async () => {
    const { grantSetupAccess, hasSetupAccess, clearSetupAccess } = await import(
      "@/features/auth/server/webauthn"
    )

    await expect(grantSetupAccess("test-setup-secret")).resolves.toBe(true)
    await expect(hasSetupAccess()).resolves.toBe(true)
    const token = cookieJar.get("gallery_setup")!
    expect(token).toMatch(/^[\w-]{43}$/)

    await clearSetupAccess()
    await expect(hasSetupAccess()).resolves.toBe(false)

    cookieJar.set("gallery_setup", token)
    await expect(hasSetupAccess()).resolves.toBe(false)
  })

  test("ignores a setup cookie the server did not issue", async () => {
    const { createRegistrationOptions, hasSetupAccess } = await import(
      "@/features/auth/server/webauthn"
    )

    for (const forged of ["granted", "true", "x".repeat(43)]) {
      cookieJar.set("gallery_setup", forged)
      await expect(hasSetupAccess()).resolves.toBe(false)
      await expect(createRegistrationOptions()).rejects.toThrow(
        "Setup is locked"
      )
    }
  })

  test("expires setup access on the server", async () => {
    const { grantSetupAccess, hasSetupAccess } = await import(
      "@/features/auth/server/webauthn"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")

    await grantSetupAccess("test-setup-secret")
    const db = await getAuthDb()
    await db.execute({
      sql: "UPDATE challenges SET expires_at = ?",
      args: [Date.now() - 1],
    })
    await expect(hasSetupAccess()).resolves.toBe(false)
  })
})

describe("registration gates", () => {
  test("locks first-passkey registration until setup is granted", async () => {
    const { createRegistrationOptions } = await import(
      "@/features/auth/server/webauthn"
    )

    await expect(createRegistrationOptions()).rejects.toThrow("Setup is locked")
    expect(generateRegistrationOptions).not.toHaveBeenCalled()
  })

  test("allows first-passkey registration after setup access", async () => {
    const { grantSetupAccess, createRegistrationOptions } = await import(
      "@/features/auth/server/webauthn"
    )

    await grantSetupAccess("test-setup-secret")
    await expect(createRegistrationOptions()).resolves.toEqual({
      challenge: "reg-challenge",
    })
    expect(cookieJar.get("gallery_challenge")).toBeTruthy()
  })

  test("requires a session before adding another passkey", async () => {
    await insertPasskey()
    const { createRegistrationOptions } = await import(
      "@/features/auth/server/webauthn"
    )

    await expect(createRegistrationOptions()).rejects.toThrow("Sign in required")
  })

  test("allows another passkey after a passkey approval", async () => {
    await insertPasskey()
    const { createSession } = await import("@/features/auth/server/session")
    const { createRegistrationOptions } = await import(
      "@/features/auth/server/webauthn"
    )

    await createSession("Mac")
    await expect(createRegistrationOptions()).rejects.toMatchObject({
      status: 403,
    })
    await expect(createRegistrationOptions(approval)).resolves.toEqual({
      challenge: "reg-challenge",
    })
  })
})

describe("registration verification", () => {
  const registrationResponse = {
    id: "cred-1",
    response: { transports: ["internal"] },
  }

  test("rejects an expired registration challenge", async () => {
    const { grantSetupAccess, createRegistrationOptions, verifyRegistration } =
      await import("@/features/auth/server/webauthn")
    const { getAuthDb } = await import("@/features/auth/server/db")

    await grantSetupAccess("test-setup-secret")
    await createRegistrationOptions()
    const db = await getAuthDb()
    await db.execute({
      sql: "UPDATE challenges SET expires_at = ? WHERE kind = 'registration:first'",
      args: [Date.now() - 1],
    })

    await expect(
      verifyRegistration(registrationResponse as never, "Mac")
    ).rejects.toThrow("Registration expired. Try again.")
  })

  test("saves the first passkey, issues recovery codes, and starts a session", async () => {
    const {
      grantSetupAccess,
      createRegistrationOptions,
      verifyRegistration,
      hasSetupAccess,
    } = await import("@/features/auth/server/webauthn")
    const { getSession, countPasskeys } = await import(
      "@/features/auth/server/session"
    )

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
    const result = await verifyRegistration(
      registrationResponse as never,
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)"
    )

    expect(result.recoveryCodes).toHaveLength(8)
    await expect(countPasskeys()).resolves.toBe(1)
    await expect(getSession()).resolves.not.toBeNull()
    await expect(hasSetupAccess()).resolves.toBe(false)
  })

  test("does not issue recovery codes when adding a later passkey", async () => {
    await insertPasskey()
    const { createSession } = await import("@/features/auth/server/session")
    const { createRegistrationOptions, verifyRegistration } = await import(
      "@/features/auth/server/webauthn"
    )

    verifyRegistrationResponse.mockResolvedValue({
      verified: true,
      registrationInfo: {
        credential: {
          id: "cred-2",
          publicKey: new Uint8Array([4, 5, 6]),
          counter: 1,
        },
        credentialDeviceType: "multiDevice",
        credentialBackedUp: true,
      },
    })

    await createSession("Mac")
    await createRegistrationOptions().catch(() => undefined)
    await createRegistrationOptions(approval)
    await expect(
      verifyRegistration(
        { id: "cred-2", response: {} } as never,
        "iPhone"
      )
    ).resolves.toEqual({ recoveryCodes: undefined })
  })
})

describe("registration authorization", () => {
  function acceptPasskey(id: string) {
    verifyRegistrationResponse.mockResolvedValue({
      verified: true,
      registrationInfo: {
        credential: { id, publicKey: new Uint8Array([1]), counter: 0 },
        credentialDeviceType: "singleDevice",
        credentialBackedUp: false,
      },
    })
  }

  test("refuses to finish a setup-time registration after the gallery is claimed", async () => {
    const { grantSetupAccess, createRegistrationOptions, verifyRegistration } =
      await import("@/features/auth/server/webauthn")
    const { countPasskeys } = await import("@/features/auth/server/session")

    await grantSetupAccess("test-setup-secret")
    await createRegistrationOptions()
    await insertPasskey({ id: "owner" })
    acceptPasskey("late")

    await expect(
      verifyRegistration({ id: "late", response: {} } as never, "Mac")
    ).rejects.toThrow("Sign in required")
    await expect(countPasskeys()).resolves.toBe(1)
  })

  test("lets a recovery sign-in add exactly one passkey without approval", async () => {
    await insertPasskey({ id: "lost" })
    const {
      consumeRecoveryCode,
      createRegistrationOptions,
      replaceRecoveryCodes,
      verifyRegistration,
    } = await import("@/features/auth/server/webauthn")
    const [code] = await replaceRecoveryCodes()
    await consumeRecoveryCode(code!, "Mac")

    await createRegistrationOptions()
    acceptPasskey("new")
    await verifyRegistration({ id: "new", response: {} } as never, "Mac")

    await expect(createRegistrationOptions()).rejects.toMatchObject({
      status: 403,
    })
  })

  test("does not extend the recovery exception to other sessions", async () => {
    await insertPasskey()
    const { consumeRecoveryCode, createRegistrationOptions, replaceRecoveryCodes } =
      await import("@/features/auth/server/webauthn")
    const { createSession } = await import("@/features/auth/server/session")
    const [code] = await replaceRecoveryCodes()
    await consumeRecoveryCode(code!, "Mac")

    cookieJar.clear()
    await createSession("other")
    await expect(createRegistrationOptions()).rejects.toMatchObject({
      status: 403,
    })
  })

  test("lets only one simultaneous request use a challenge", async () => {
    await insertPasskey()
    const { createAuthenticationOptions, verifyAuthentication } = await import(
      "@/features/auth/server/webauthn"
    )
    verifyAuthenticationResponse.mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 1 },
    })
    await createAuthenticationOptions()
    const cookie = cookieJar.get("gallery_challenge")!

    const attempts = [1, 2, 3].map(() => {
      cookieJar.set("gallery_challenge", cookie)
      return verifyAuthentication({ id: "passkey-1" } as never, "Mac")
    })
    const results = await Promise.allSettled(attempts)
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1)
  })
})

describe("authentication", () => {
  test("refuses sign-in before the gallery is set up", async () => {
    const { createAuthenticationOptions } = await import(
      "@/features/auth/server/webauthn"
    )

    await expect(createAuthenticationOptions()).rejects.toThrow(
      "This gallery is not set up yet"
    )
  })

  test("rejects an expired authentication challenge", async () => {
    await insertPasskey()
    const { createAuthenticationOptions, verifyAuthentication } = await import(
      "@/features/auth/server/webauthn"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createAuthenticationOptions()
    const db = await getAuthDb()
    await db.execute({
      sql: "UPDATE challenges SET expires_at = ?",
      args: [Date.now() - 1],
    })

    await expect(
      verifyAuthentication({ id: "passkey-1" } as never, "Mac")
    ).rejects.toThrow("Sign-in expired. Try again.")
  })

  test("rejects an unknown passkey", async () => {
    await insertPasskey()
    const { createAuthenticationOptions, verifyAuthentication } = await import(
      "@/features/auth/server/webauthn"
    )

    await createAuthenticationOptions()
    await expect(
      verifyAuthentication({ id: "missing" } as never, "Mac")
    ).rejects.toThrow("Unknown passkey")
  })

  test("creates a session after a verified passkey assertion", async () => {
    await insertPasskey({ counter: 3 })
    const { createAuthenticationOptions, verifyAuthentication } = await import(
      "@/features/auth/server/webauthn"
    )
    const { getSession } = await import("@/features/auth/server/session")
    const { getAuthDb } = await import("@/features/auth/server/db")

    verifyAuthenticationResponse.mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 4 },
    })

    await createAuthenticationOptions()
    await verifyAuthentication({ id: "passkey-1" } as never, "Mac")

    await expect(getSession()).resolves.not.toBeNull()
    const db = await getAuthDb()
    const row = await db.execute({
      sql: "SELECT counter FROM passkeys WHERE id = ?",
      args: ["passkey-1"],
    })
    expect(Number(row.rows[0]?.counter)).toBe(4)
  })
})

describe("recovery codes", () => {
  test("issues eight codes and consumes one only once", async () => {
    const { replaceRecoveryCodes, consumeRecoveryCode } = await import(
      "@/features/auth/server/webauthn"
    )
    const { getSession } = await import("@/features/auth/server/session")

    const codes = await replaceRecoveryCodes()
    expect(codes).toHaveLength(8)

    await consumeRecoveryCode(codes[0]!.toLowerCase(), "Mac")
    await expect(getSession()).resolves.not.toBeNull()
    await expect(consumeRecoveryCode(codes[0]!, "Mac")).rejects.toThrow(
      "Invalid recovery code"
    )
  })

  test("rejects short or unknown codes", async () => {
    const { replaceRecoveryCodes, consumeRecoveryCode } = await import(
      "@/features/auth/server/webauthn"
    )

    await replaceRecoveryCodes()
    await expect(consumeRecoveryCode("SHORT", "Mac")).rejects.toThrow(
      "Invalid recovery code"
    )
    await expect(
      consumeRecoveryCode("ZZZZ-ZZZZ-ZZZZ", "Mac")
    ).rejects.toThrow("Invalid recovery code")
  })

  test("invalidates unused codes after rotation", async () => {
    const { replaceRecoveryCodes, consumeRecoveryCode } = await import(
      "@/features/auth/server/webauthn"
    )

    const original = await replaceRecoveryCodes()
    const rotated = await replaceRecoveryCodes()

    expect(rotated).toHaveLength(8)
    await expect(consumeRecoveryCode(original[0]!, "Mac")).rejects.toThrow(
      "Invalid recovery code"
    )
    await expect(
      consumeRecoveryCode(rotated[0]!, "Mac")
    ).resolves.toBeUndefined()
  })

  test("lets only one simultaneous request use a code", async () => {
    const { replaceRecoveryCodes, consumeRecoveryCode } = await import(
      "@/features/auth/server/webauthn"
    )
    const [code] = await replaceRecoveryCodes()

    const results = await Promise.allSettled(
      [1, 2, 3].map(() => consumeRecoveryCode(code!, "Mac"))
    )
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1)
  })

  test("drops the previous live challenge when a new one is saved", async () => {
    await insertPasskey()
    const { createAuthenticationOptions } = await import(
      "@/features/auth/server/webauthn"
    )
    const { getAuthDb } = await import("@/features/auth/server/db")

    await createAuthenticationOptions()
    const firstId = cookieJar.get("gallery_challenge")
    await createAuthenticationOptions()
    const secondId = cookieJar.get("gallery_challenge")

    expect(firstId).toBeTruthy()
    expect(secondId).toBeTruthy()
    expect(secondId).not.toBe(firstId)

    const db = await getAuthDb()
    const rows = await db.execute({
      sql: "SELECT id FROM challenges WHERE id IN (?, ?)",
      args: [firstId!, secondId!],
    })
    expect(rows.rows.map((row) => row.id)).toEqual([secondId])
  })
})
