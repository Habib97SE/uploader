import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}))

describe("SharePinForm", () => {
  test("unlocks a shared file after the visitor enters the PIN", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }))
    vi.stubGlobal("fetch", fetchMock)

    const { SharePinForm } = await import(
      "@/features/shares/components/share-pin-form"
    )
    render(
      <SharePinForm token="abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG" />
    )

    fireEvent.input(screen.getByLabelText("Share PIN"), {
      target: { value: "2468" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/shares/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG/unlock",
        expect.objectContaining({ method: "POST" })
      )
      expect(refresh).toHaveBeenCalled()
    })
  })

  test("unlocks from the PIN field value even if React state did not change", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }))
    vi.stubGlobal("fetch", fetchMock)

    const { SharePinForm } = await import(
      "@/features/shares/components/share-pin-form"
    )
    render(
      <SharePinForm token="abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG" />
    )

    const input = screen.getByLabelText("Share PIN") as HTMLInputElement
    input.value = "2468"
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/shares/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG/unlock",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ pin: "2468" }),
        })
      )
    })
  })
})
