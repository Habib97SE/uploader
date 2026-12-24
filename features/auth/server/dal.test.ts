/** @vitest-environment node */
import { beforeEach, describe, expect, test, vi } from "vitest"

const getSession = vi.fn()
const redirect = vi.fn()

vi.mock("@/features/auth/server/session", () => ({
  getSession: (...args: unknown[]) => getSession(...args),
}))

vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => redirect(...args),
}))

beforeEach(() => {
  getSession.mockReset()
  redirect.mockReset()
})

describe("requireApiSession", () => {
  test("returns 401 when there is no session", async () => {
    getSession.mockResolvedValue(null)
    const { requireApiSession } = await import("@/features/auth/server/dal")

    const response = await requireApiSession()

    expect(response?.status).toBe(401)
    await expect(response?.json()).resolves.toEqual({
      error: "Sign in required",
    })
  })

  test("returns null when a session is present", async () => {
    getSession.mockResolvedValue({
      idHash: "abc",
      createdAt: 1,
      expiresAt: 2,
    })
    const { requireApiSession } = await import("@/features/auth/server/dal")

    await expect(requireApiSession()).resolves.toBeNull()
  })
})

describe("requireSession", () => {
  test("redirects to login when there is no session", async () => {
    getSession.mockResolvedValue(null)
    redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT")
    })
    const { requireSession } = await import("@/features/auth/server/dal")

    await expect(requireSession()).rejects.toThrow("NEXT_REDIRECT")
    expect(redirect).toHaveBeenCalledWith("/login")
  })

  test("returns the current session", async () => {
    const session = { idHash: "abc", createdAt: 1, expiresAt: 2 }
    getSession.mockResolvedValue(session)
    const { requireSession } = await import("@/features/auth/server/dal")

    await expect(requireSession()).resolves.toEqual(session)
    expect(redirect).not.toHaveBeenCalled()
  })
})
