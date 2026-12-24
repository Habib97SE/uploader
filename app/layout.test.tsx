import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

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
      <RootLayout params={Promise.resolve({})}>
        <p>Page content</p>
      </RootLayout>
    )

    expect(screen.getByText("Page content")).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute("lang", "en")
  })
})
