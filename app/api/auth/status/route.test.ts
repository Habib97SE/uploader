/** @vitest-environment node */
import { beforeEach, describe, expect, test, vi } from "vitest"

const connection = vi.fn()
const countPasskeys = vi.fn()
const getSession = vi.fn()
const hasSetupAccess = vi.fn()

vi.mock("next/server", () => ({
  connection: (...args: unknown[]) => connection(...args),
}))

vi.mock("@/features/auth/server/session", () => ({
  countPasskeys: (...args: unknown[]) => countPasskeys(...args),
  getSession: (...args: unknown[]) => getSession(...args),
}))

vi.mock("@/features/auth/server/webauthn", () => ({
  hasSetupAccess: (...args: unknown[]) => hasSetupAccess(...args),
}))

beforeEach(() => {
  connection.mockReset()
  countPasskeys.mockReset()
  getSession.mockReset()
  hasSetupAccess.mockReset()
  connection.mockResolvedValue(undefined)
})

describe("GET /api/auth/status", () => {
  test.each([
    {
      passkeys: 0,
      session: null,
      setupAccess: false,
      expected: { configured: false, signedIn: false, setupAccess: false },
    },
    {
      passkeys: 0,
      session: null,
      setupAccess: true,
      expected: { configured: false, signedIn: false, setupAccess: true },
    },
    {
      passkeys: 1,
      session: null,
      setupAccess: false,
      expected: { configured: true, signedIn: false, setupAccess: false },
    },
    {
      passkeys: 1,
      session: { idHash: "abc" },
      setupAccess: false,
      expected: { configured: true, signedIn: true, setupAccess: false },
    },
  ])(
    "reports configured=$expected.configured signedIn=$expected.signedIn setupAccess=$expected.setupAccess",
    async ({ passkeys, session, setupAccess, expected }) => {
      countPasskeys.mockResolvedValue(passkeys)
      getSession.mockResolvedValue(session)
      hasSetupAccess.mockResolvedValue(setupAccess)

      const { GET } = await import("@/app/api/auth/status/route")
      const response = await GET()

      expect(connection).toHaveBeenCalled()
      await expect(response.json()).resolves.toEqual(expected)
    }
  )
})
