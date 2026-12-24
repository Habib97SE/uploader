import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("@/features/auth/components/require-auth", () => ({
  RequireAuth: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock("@/features/auth/components/security-loader", () => ({
  SecurityLoader: () => <div>Security loader</div>,
}))

describe("SecurityPage", () => {
  test("shows the security heading and gated loader", async () => {
    const { default: SecurityPage } = await import("@/app/security/page")

    render(<SecurityPage />)

    expect(screen.getByRole("heading", { name: "Security" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Back" })).toHaveAttribute(
      "href",
      "/"
    )
    expect(screen.getByText("Security loader")).toBeInTheDocument()
  })
})
