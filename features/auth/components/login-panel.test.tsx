import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { LoginPanel } from "@/features/auth/components/login-panel"

const { replace, refresh, startAuthentication, startRegistration, router } =
  vi.hoisted(() => {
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

describe("LoginPanel", () => {
  test("redirects home when the gallery is already signed in", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ configured: true, signedIn: true, setupAccess: false })
      )
    )

    render(<LoginPanel />)

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/")
    })
  })

  test("shows the setup form and unlocks passkey creation", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/auth/status") {
        return jsonResponse({
          configured: false,
          signedIn: false,
          setupAccess: false,
        })
      }
      if (url === "/api/auth/setup") {
        return jsonResponse({ ok: true })
      }
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<LoginPanel />)

    expect(await screen.findByText("Set up your gallery")).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Setup secret"), {
      target: { value: "setup-secret" },
    })
    fireEvent.submit(screen.getByLabelText("Setup secret").closest("form")!)

    expect(
      await screen.findByRole("button", { name: "Create passkey with Face ID" })
    ).toBeInTheDocument()
  })

  test("shows an error when the setup secret is wrong", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/status") {
          return jsonResponse({
            configured: false,
            signedIn: false,
            setupAccess: false,
          })
        }
        return jsonResponse({ error: "Setup secret is incorrect" }, 401)
      })
    )

    render(<LoginPanel />)
    await screen.findByLabelText("Setup secret")
    fireEvent.change(screen.getByLabelText("Setup secret"), {
      target: { value: "wrong" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Continue" }))

    expect(
      await screen.findByText("Setup secret is incorrect")
    ).toBeInTheDocument()
  })

  test("signs in with a passkey when the gallery is configured", async () => {
    startAuthentication.mockResolvedValue({ id: "passkey-1" })
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/status") {
          return jsonResponse({
            configured: true,
            signedIn: false,
            setupAccess: false,
          })
        }
        if (url === "/api/auth/login/options") {
          return jsonResponse({ challenge: "abc" })
        }
        if (url === "/api/auth/login/verify") {
          return jsonResponse({ ok: true })
        }
        throw new Error(`unexpected fetch ${url}`)
      })
    )

    render(<LoginPanel />)
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign in with Face ID" })
    )

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/")
    })
    expect(refresh).toHaveBeenCalled()
  })

  test("unlocks with a recovery code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/status") {
          return jsonResponse({
            configured: true,
            signedIn: false,
            setupAccess: false,
          })
        }
        if (url === "/api/auth/recovery") {
          return jsonResponse({ ok: true })
        }
        throw new Error(`unexpected fetch ${url}`)
      })
    )

    render(<LoginPanel />)
    fireEvent.click(
      await screen.findByRole("button", { name: "Use a recovery code" })
    )
    fireEvent.change(screen.getByPlaceholderText("XXXX-XXXX-XXXX"), {
      target: { value: "ABCD-2345-EFGH" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: "Unlock with recovery code" })
    )

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/security")
    })
  })

  test("shows a load error when status cannot be fetched", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline")
      })
    )

    render(<LoginPanel />)

    expect(await screen.findByText("Could not load sign-in")).toBeInTheDocument()
  })
})
