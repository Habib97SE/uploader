import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

const replace = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/files",
}))

import { FilesViewToggle } from "@/features/files/components/files-view-toggle"

beforeEach(() => {
  replace.mockReset()
})

describe("FilesViewToggle", () => {
  test("switches to the grid view and keeps filters", () => {
    render(
      <FilesViewToggle
        view="list"
        filters={{ query: "holiday", type: "photo", year: "2024" }}
      />
    )

    expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    fireEvent.click(screen.getByRole("button", { name: "Grid view" }))
    expect(replace).toHaveBeenCalledWith(
      "/files?q=holiday&type=photo&year=2024&view=grid",
      { scroll: false }
    )
  })

  test("switches back to the list view", () => {
    render(
      <FilesViewToggle
        view="grid"
        filters={{ query: "", type: "all", year: "all" }}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "List view" }))
    expect(replace).toHaveBeenCalledWith("/files", { scroll: false })
  })

  test("does not navigate when the current view is clicked", () => {
    render(
      <FilesViewToggle
        view="list"
        filters={{ query: "", type: "all", year: "all" }}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "List view" }))
    expect(replace).not.toHaveBeenCalled()
  })
})
