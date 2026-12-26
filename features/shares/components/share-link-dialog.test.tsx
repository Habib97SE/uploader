import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

describe("ShareLinkDialog", () => {
  test("creates a share link after choosing an expiry", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith("/api/shares?") && !init?.method) {
        return Response.json({ shares: [] })
      }
      if (url === "/api/shares" && init?.method === "POST") {
        return Response.json(
          {
            share: {
              id: "share_12345678",
              fileName: "2024-06-15/1-holiday.jpg",
              createdAt: 1,
              expiresAt: Date.now() + 1000,
              pinRequired: false,
              lastOpenedAt: null,
              openCount: 0,
              accesses: [],
              path: "/s/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG",
            },
          },
          { status: 201 }
        )
      }
      return Response.json({ error: "unexpected" }, { status: 500 })
    })
    vi.stubGlobal("fetch", fetchMock)

    const { ShareLinkDialog } = await import(
      "@/features/shares/components/share-link-dialog"
    )
    render(
      <ShareLinkDialog
        fileName="2024-06-15/1-holiday.jpg"
        open
        onOpenChange={() => undefined}
      />
    )

    expect(
      await screen.findByRole("heading", { name: "Share link" })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "1 day" }))
    fireEvent.click(screen.getByRole("button", { name: "Create link" }))

    await waitFor(() => {
      expect(screen.getByLabelText("Shareable link")).toHaveValue(
        `${window.location.origin}/s/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG`
      )
    })
  })

  test("shows a custom expiry field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ shares: [] }))
    )
    const { ShareLinkDialog } = await import(
      "@/features/shares/components/share-link-dialog"
    )
    render(
      <ShareLinkDialog
        fileName="2024-06-15/1-holiday.jpg"
        open
        onOpenChange={() => undefined}
      />
    )

    fireEvent.click(await screen.findByRole("button", { name: "Custom" }))
    expect(screen.getByLabelText("Custom expiry date and time")).toBeInTheDocument()
  })

  test("creates a PIN-protected share link when requested", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith("/api/shares?") && !init?.method) {
        return Response.json({ shares: [] })
      }
      if (url === "/api/shares" && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toMatchObject({ pin: "2468" })
        return Response.json(
          {
            share: {
              id: "share_12345678",
              fileName: "2024-06-15/1-holiday.jpg",
              createdAt: 1,
              expiresAt: Date.now() + 1000,
              pinRequired: true,
              lastOpenedAt: null,
              openCount: 0,
              accesses: [],
              path: "/s/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG",
            },
          },
          { status: 201 }
        )
      }
      return Response.json({ error: "unexpected" }, { status: 500 })
    })
    vi.stubGlobal("fetch", fetchMock)

    const { ShareLinkDialog } = await import(
      "@/features/shares/components/share-link-dialog"
    )
    render(
      <ShareLinkDialog
        fileName="2024-06-15/1-holiday.jpg"
        open
        onOpenChange={() => undefined}
      />
    )

    fireEvent.click(await screen.findByLabelText("Require a PIN"))
    fireEvent.change(screen.getByLabelText("Share PIN"), {
      target: { value: "2468" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Create link" }))

    await waitFor(() => {
      expect(screen.getByLabelText("Shareable link")).toBeVisible()
      expect(screen.getByLabelText("PIN for this link")).toHaveValue("2468")
    })
  })
})
