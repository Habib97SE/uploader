/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { isE2eAuthBypassEnabled } from "@/features/auth/e2e-bypass"
import {
  applyTestAuthEnv,
  restoreEnv,
  snapshotEnv,
} from "@/test/auth-env"

const originalEnv = snapshotEnv()

beforeEach(() => {
  applyTestAuthEnv({ NODE_ENV: "development" })
})

afterEach(() => {
  restoreEnv(originalEnv)
})

describe("isE2eAuthBypassEnabled", () => {
  test("stays off unless the E2E flag is set", () => {
    expect(isE2eAuthBypassEnabled()).toBe(false)
  })

  test("turns on for local E2E runs", () => {
    applyTestAuthEnv({
      NODE_ENV: "development",
      E2E_AUTH_BYPASS: "1",
    })

    expect(isE2eAuthBypassEnabled()).toBe(true)
  })

  test("ignores the flag in production", () => {
    applyTestAuthEnv({
      NODE_ENV: "production",
      E2E_AUTH_BYPASS: "1",
    })

    expect(isE2eAuthBypassEnabled()).toBe(false)
  })

  test("ignores the flag on Vercel", () => {
    applyTestAuthEnv({
      NODE_ENV: "development",
      E2E_AUTH_BYPASS: "1",
      VERCEL: "1",
    })

    expect(isE2eAuthBypassEnabled()).toBe(false)
  })
})
