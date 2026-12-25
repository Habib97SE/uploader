import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("next/server", () => ({ connection: async () => undefined }))

vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "geist-sans" }),
  Geist_Mono: () => ({ variable: "geist-mono" }),
}))

describe("RootLayout", () => {
  test("exposes private gallery metadata and wraps page content", async () => {
    const { default: RootLayout, metadata } = await import("@/app/layout")

    expect(metadata.title).toBe("Gallery backup")
    expect(metadata.robots).toEqual({ index: false, follow: false })

    render(
      await RootLayout({
        params: Promise.resolve({}),
        children: <p>Page content</p>,
      })
    )

    expect(screen.getByText("Page content")).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute("lang", "en")
  })
})
