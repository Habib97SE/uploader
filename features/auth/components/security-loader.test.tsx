import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("@/features/auth/server/webauthn", () => ({
  listPublicPasskeys: async () => [
    {
      id: "pk-1",
      name: "Mac",
      createdAt: new Date(2024, 5, 15, 12, 0, 0).getTime(),
      lastUsedAt: null,
    },
  ],
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}))

describe("SecurityLoader", () => {
  test("loads passkeys into the security panel", async () => {
    const { SecurityLoader } = await import(
      "@/features/auth/components/security-loader"
    )

    render(await SecurityLoader())

    expect(screen.getByText("Mac")).toBeInTheDocument()
    expect(screen.getByText(/Never used/)).toBeInTheDocument()
  })
})
