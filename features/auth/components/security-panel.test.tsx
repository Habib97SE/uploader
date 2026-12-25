import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { SecurityPanel } from "@/features/auth/components/security-panel"

const { replace, refresh, startAuthentication, startRegistration, router } = vi.hoisted(() => {
  const replace = vi.fn()
  const refresh = vi.fn()
  return {
    replace,
    refresh,
    startAuthentication: vi.fn(),
    startRegistration: vi.fn(),
    router: { replace, refresh },
  }
})

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}))

vi.mock("@simplewebauthn/browser", () => ({
  startAuthentication: (...args: unknown[]) => startAuthentication(...args),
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
  startAuthentication.mockReset()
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

  test("asks for a passkey and retries when the sign-in is too old", async () => {
    startAuthentication.mockResolvedValue({ id: "pk-1" })
    let rotations = 0
    const fetchMock = vi.fn(async (url: string) => {
      if (url !== "/api/auth/recovery") return jsonResponse({ ok: true })
      rotations += 1
      return rotations === 1
        ? jsonResponse({ error: "Confirm", code: "reauth_required" }, 403)
        : jsonResponse({ ok: true, recoveryCodes: ["AAAA-BBBB-CCCC"] })
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<SecurityPanel initialPasskeys={passkeys} />)
    fireEvent.click(
      screen.getByRole("button", { name: "Create new recovery codes" })
    )

    expect(await screen.findByText("AAAA-BBBB-CCCC")).toBeInTheDocument()
    expect(startAuthentication).toHaveBeenCalledTimes(1)
  })

  test("does not offer to remove the only passkey", () => {
    render(<SecurityPanel initialPasskeys={passkeys} />)
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull()
  })

  test("removes a passkey only after confirmation", async () => {
    const iphone = { ...passkeys[0]!, id: "pk-2", name: "iPhone" }
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      jsonResponse(init?.method === "DELETE" ? { ok: true } : { passkeys })
    )
    vi.stubGlobal("fetch", fetchMock)

    render(<SecurityPanel initialPasskeys={[...passkeys, iphone]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Remove iPhone/ }))
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Remove passkey" }))
    await waitFor(() => {
      expect(screen.queryByText("iPhone")).toBeNull()
    })
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/passkeys",
      expect.objectContaining({
        method: "DELETE",
        body: JSON.stringify({ id: "pk-2" }),
      })
    )
  })
})
