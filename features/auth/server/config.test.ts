/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import {
  applyTestAuthEnv,
  restoreEnv,
  snapshotEnv,
} from "@/test/auth-env"
import { cookieOptions, getAuthConfig } from "@/features/auth/server/config"

const originalEnv = snapshotEnv()

beforeEach(() => {
  applyTestAuthEnv()
})

afterEach(() => {
  restoreEnv(originalEnv)
})

describe("getAuthConfig", () => {
  test("uses development cookie names and local defaults", () => {
    applyTestAuthEnv({
      NODE_ENV: "development",
      WEBAUTHN_RP_ID: undefined,
      WEBAUTHN_ORIGIN: undefined,
      TURSO_DATABASE_URL: undefined,
    })

    const config = getAuthConfig()

    expect(config.isProduction).toBe(false)
    expect(config.rpID).toBe("localhost")
    expect(config.origins).toEqual(["http://localhost:3000"])
    expect(config.databaseUrl).toBe("file:.data/auth.sqlite")
    expect(config.sessionCookie).toBe("gallery_session")
    expect(config.challengeCookie).toBe("gallery_challenge")
    expect(config.setupCookie).toBe("gallery_setup")
    expect(config.rpName).toBe("Gallery backup")
  })

  test("parses a comma-separated origin list", () => {
    applyTestAuthEnv({
      WEBAUTHN_ORIGIN: " https://drive.example, http://localhost:3000, ",
    })

    expect(getAuthConfig().origins).toEqual([
      "https://drive.example",
      "http://localhost:3000",
    ])
  })

  test("uses host-prefixed cookies in production", () => {
    applyTestAuthEnv({
      NODE_ENV: "production",
      WEBAUTHN_RP_ID: "drive.example",
      WEBAUTHN_ORIGIN: "https://drive.example",
      TURSO_DATABASE_URL: "libsql://gallery.example",
      TURSO_AUTH_TOKEN: "token",
    })

    const config = getAuthConfig()

    expect(config.isProduction).toBe(true)
    expect(config.sessionCookie).toBe("__Host-gallery_session")
    expect(config.challengeCookie).toBe("__Host-gallery_challenge")
    expect(config.setupCookie).toBe("__Host-gallery_setup")
    expect(config.databaseToken).toBe("token")
  })

  test("requires WebAuthn RP ID and origin in production", () => {
    applyTestAuthEnv({
      NODE_ENV: "production",
      WEBAUTHN_RP_ID: undefined,
      WEBAUTHN_ORIGIN: undefined,
      TURSO_DATABASE_URL: "libsql://gallery.example",
    })

    expect(() => getAuthConfig()).toThrow(
      "WebAuthn RP ID and origin must be configured"
    )
  })

  test("requires a hosted database URL in production", () => {
    applyTestAuthEnv({
      NODE_ENV: "production",
      WEBAUTHN_RP_ID: "drive.example",
      WEBAUTHN_ORIGIN: "https://drive.example",
      TURSO_DATABASE_URL: undefined,
    })

    expect(() => getAuthConfig()).toThrow(
      "TURSO_DATABASE_URL is required in production"
    )
  })

  test("rejects a file database on Vercel", () => {
    applyTestAuthEnv({
      TURSO_DATABASE_URL: "file:.data/auth.sqlite",
      VERCEL: "1",
    })

    expect(() => getAuthConfig()).toThrow(
      "Vercel auth storage must use a hosted Turso database"
    )
  })

  test("requires setup and session secrets", () => {
    applyTestAuthEnv({ AUTH_SETUP_SECRET: undefined })
    expect(() => getAuthConfig()).toThrow(
      "Missing environment variable: AUTH_SETUP_SECRET"
    )

    applyTestAuthEnv({ AUTH_SESSION_SECRET: "  " })
    expect(() => getAuthConfig()).toThrow(
      "Missing environment variable: AUTH_SESSION_SECRET"
    )
  })

  test("rejects a short setup secret", () => {
    applyTestAuthEnv({ AUTH_SETUP_SECRET: "too-short" })
    expect(() => getAuthConfig()).toThrow(
      "AUTH_SETUP_SECRET must be at least 16 characters"
    )
  })
})

describe("cookieOptions", () => {
  test("sets httpOnly strict cookies and enables secure in production", () => {
    applyTestAuthEnv({ NODE_ENV: "development" })
    expect(cookieOptions(60)).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/",
      maxAge: 60,
    })

    applyTestAuthEnv({
      NODE_ENV: "production",
      WEBAUTHN_RP_ID: "drive.example",
      WEBAUTHN_ORIGIN: "https://drive.example",
      TURSO_DATABASE_URL: "libsql://gallery.example",
    })
    expect(cookieOptions(0).secure).toBe(true)
  })
})
