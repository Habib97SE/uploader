/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { isAuthBypassEnabled } from "@/features/auth/auth-bypass"
import {
  applyTestAuthEnv,
  restoreEnv,
  snapshotEnv,
} from "@/test/auth-env"

const originalEnv = snapshotEnv()

beforeEach(() => {
  applyTestAuthEnv({ NODE_ENV: "test" })
})

afterEach(() => {
  restoreEnv(originalEnv)
})

describe("isAuthBypassEnabled", () => {
  test("stays off in tests unless the E2E flag is set", () => {
    expect(isAuthBypassEnabled()).toBe(false)
  })

  test("turns on for local development", () => {
    applyTestAuthEnv({ NODE_ENV: "development" })

    expect(isAuthBypassEnabled()).toBe(true)
  })

  test("turns on for local E2E runs", () => {
    applyTestAuthEnv({
      NODE_ENV: "test",
      E2E_AUTH_BYPASS: "1",
    })

    expect(isAuthBypassEnabled()).toBe(true)
  })

  test("keeps auth on in development when AUTH_REQUIRED is set", () => {
    applyTestAuthEnv({
      NODE_ENV: "development",
      AUTH_REQUIRED: "1",
    })

    expect(isAuthBypassEnabled()).toBe(false)
  })

  test("ignores development and the E2E flag in production", () => {
    applyTestAuthEnv({
      NODE_ENV: "production",
      E2E_AUTH_BYPASS: "1",
    })

    expect(isAuthBypassEnabled()).toBe(false)
  })

  test("ignores development and the E2E flag on Vercel", () => {
    applyTestAuthEnv({
      NODE_ENV: "development",
      E2E_AUTH_BYPASS: "1",
      VERCEL: "1",
    })

    expect(isAuthBypassEnabled()).toBe(false)
  })
})
