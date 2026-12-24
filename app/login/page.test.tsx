import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("@/features/auth/components/login-panel", () => ({
  LoginPanel: () => <div>Login panel</div>,
}))

describe("LoginPage", () => {
  test("renders the private gallery sign-in copy", async () => {
    const { default: LoginPage } = await import("@/app/login/page")
    render(<LoginPage />)

    expect(screen.getByRole("heading", { name: "Gallery backup" })).toBeInTheDocument()
    expect(
      screen.getByText("This gallery is private. Sign in to continue.")
    ).toBeInTheDocument()
    expect(screen.getByText("Login panel")).toBeInTheDocument()
  })
})
