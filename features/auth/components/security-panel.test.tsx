import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { SecurityPanel } from "@/features/auth/components/security-panel"

const { replace, refresh, startRegistration, router } = vi.hoisted(() => {
  const replace = vi.fn()
  const refresh = vi.fn()
  return {
    replace,
    refresh,
    startRegistration: vi.fn(),
    router: { replace, refresh },
  }
})

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}))

vi.mock("@simplewebauthn/browser", () => ({
  startRegistration: (...args: unknown[]) => startRegistration(...args),
}))

const passkeys = [
  {
    id: "pk-1",
    name: "Mac",
    createdAt: new Date(2024, 5, 15, 12, 0, 0).getTime(),
    lastUsedAt: null,
  },
]

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

beforeEach(() => {
  replace.mockReset()
  refresh.mockReset()
  startRegistration.mockReset()
  vi.unstubAllGlobals()
})

describe("SecurityPanel", () => {
  test("lists registered devices and never-used status", () => {
    render(<SecurityPanel initialPasskeys={passkeys} />)

    expect(screen.getByText("Mac")).toBeInTheDocument()
    expect(screen.getByText(/Never used/)).toBeInTheDocument()
  })

  test("creates new recovery codes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          ok: true,
          recoveryCodes: ["AAAA-BBBB-CCCC", "DDDD-EEEE-FFFF"],
        })
      )
    )

    render(<SecurityPanel initialPasskeys={passkeys} />)
    fireEvent.click(
      screen.getByRole("button", { name: "Create new recovery codes" })
    )

    expect(await screen.findByText("AAAA-BBBB-CCCC")).toBeInTheDocument()
    expect(screen.getByText("DDDD-EEEE-FFFF")).toBeInTheDocument()
  })

  test("shows an error when recovery rotation fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "Sign in required" }, 401))
    )

    render(<SecurityPanel initialPasskeys={passkeys} />)
    fireEvent.click(
      screen.getByRole("button", { name: "Create new recovery codes" })
    )

    expect(await screen.findByText("Sign in required")).toBeInTheDocument()
  })

  test("signs out and returns to login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ ok: true }))
    )

    render(<SecurityPanel initialPasskeys={passkeys} />)
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }))

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login")
    })
  })
})
