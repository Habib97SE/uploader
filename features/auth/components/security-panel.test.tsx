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

const sessions = [
  { id: "s-1", name: "Windows", createdAt: 1, lastSeenAt: 2, current: true },
  { id: "s-2", name: "Android", createdAt: 1, lastSeenAt: 2, current: false },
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
    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)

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

    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)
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

    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)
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

    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }))

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login")
    })
  })

  test("signs the server's challenge and sends the request again", async () => {
    startAuthentication.mockResolvedValue({ id: "signed" })
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      String(init?.body).includes("confirmation")
        ? jsonResponse({ ok: true, recoveryCodes: ["AAAA-BBBB-CCCC"] })
        : jsonResponse(
            {
              error: "Confirm",
              code: "confirmation_required",
              options: { challenge: "c" },
            },
            403
          )
    )
    vi.stubGlobal("fetch", fetchMock)

    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)
    fireEvent.click(
      screen.getByRole("button", { name: "Create new recovery codes" })
    )

    expect(await screen.findByText("AAAA-BBBB-CCCC")).toBeInTheDocument()
    expect(startAuthentication).toHaveBeenCalledWith({
      optionsJSON: { challenge: "c" },
    })
    expect(fetchMock.mock.lastCall?.[1]?.body).toBe(
      JSON.stringify({ rotate: true, confirmation: { id: "signed" } })
    )
  })

  test("waits for a second tap to create a passkey after confirming", async () => {
    startAuthentication.mockResolvedValue({ id: "signed" })
    startRegistration.mockResolvedValue({ id: "new" })
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url !== "/api/auth/register/options") {
          return jsonResponse({ ok: true, passkeys })
        }
        return String(init?.body).includes("confirmation")
          ? jsonResponse({ challenge: "registration" })
          : jsonResponse(
              { code: "confirmation_required", options: { challenge: "c" } },
              403
            )
      })
    )

    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)
    fireEvent.click(screen.getByRole("button", { name: "Add this device" }))

    const create = await screen.findByRole("button", { name: "Create passkey" })
    expect(startRegistration).not.toHaveBeenCalled()
    await waitFor(() => expect(create).toBeEnabled())
    fireEvent.click(create)

    expect(
      await screen.findByRole("button", { name: "Add this device" })
    ).toBeInTheDocument()
    expect(startRegistration).toHaveBeenCalledWith({
      optionsJSON: { challenge: "registration" },
    })
  })

  test("signs out another device but offers no button for this one", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      jsonResponse(
        init?.method === "DELETE" ? { ok: true } : { sessions: [sessions[0]] }
      )
    )
    vi.stubGlobal("fetch", fetchMock)

    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)
    expect(screen.getByText("Windows (this session)")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Sign out Windows/ })).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: /^Sign out Android/ }))
    await waitFor(() => expect(screen.queryByText("Android")).toBeNull())
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/sessions",
      expect.objectContaining({
        method: "DELETE",
        body: JSON.stringify({ id: "s-2" }),
      })
    )
  })

  test("does not offer to remove the only passkey", () => {
    render(<SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />)
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull()
  })

  test("removes a passkey only after confirmation", async () => {
    const iphone = { ...passkeys[0]!, id: "pk-2", name: "iPhone" }
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      jsonResponse(
        init?.method === "DELETE" ? { ok: true } : { passkeys, sessions }
      )
    )
    vi.stubGlobal("fetch", fetchMock)

    render(
      <SecurityPanel
        initialPasskeys={[...passkeys, iphone]}
        initialSessions={sessions}
      />
    )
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
