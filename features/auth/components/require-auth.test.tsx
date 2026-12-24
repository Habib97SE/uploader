import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

const requireSession = vi.fn()

vi.mock("@/features/auth/server/dal", () => ({
  requireSession: (...args: unknown[]) => requireSession(...args),
}))

beforeEach(() => {
  requireSession.mockReset()
})

describe("RequireAuth", () => {
  test("renders children after a session is confirmed", async () => {
    requireSession.mockResolvedValue({ idHash: "abc" })
    const { RequireAuth } = await import(
      "@/features/auth/components/require-auth"
    )

    render(await RequireAuth({ children: <p>Private gallery</p> }))

    expect(screen.getByText("Private gallery")).toBeInTheDocument()
  })

  test("does not render children when the session check fails", async () => {
    requireSession.mockRejectedValue(new Error("NEXT_REDIRECT"))
    const { RequireAuth } = await import(
      "@/features/auth/components/require-auth"
    )

    await expect(
      RequireAuth({ children: <p>Private gallery</p> })
    ).rejects.toThrow("NEXT_REDIRECT")
  })
})
