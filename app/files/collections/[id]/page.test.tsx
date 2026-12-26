import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("@/features/auth/components/require-auth", () => ({
  RequireAuth: () => <div>Auth gate</div>,
}))

vi.mock("@/features/collections", () => ({
  CollectionBrowser: () => <div>Collection browser</div>,
}))

describe("CollectionPage", () => {
  test("shows the collection chrome and auth gate", async () => {
    const { default: CollectionPage } = await import(
      "@/app/files/collections/[id]/page"
    )

    render(
      <CollectionPage params={Promise.resolve({ id: "col_12345678" })} />
    )

    expect(
      screen.getByText("Photos and videos in this collection.")
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "All files" })).toHaveAttribute(
      "href",
      "/files"
    )
    expect(screen.getAllByText("Auth gate")).toHaveLength(2)
    expect(screen.queryByText("Collection browser")).toBeNull()
  })
})
