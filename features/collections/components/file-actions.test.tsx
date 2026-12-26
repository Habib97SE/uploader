import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}))

describe("FileActions", () => {
  test("opens the add to collection modal from the file menu", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          collections: [
            { id: "col_12345678", name: "Trip", containsFile: false },
          ],
        })
      )
    )

    const { FileActions } = await import(
      "@/features/collections/components/file-actions"
    )
    render(<FileActions fileName="2024-06-15/1-holiday.jpg" />)

    fireEvent.click(
      screen.getByRole("button", { name: "Actions for holiday.jpg" })
    )
    expect(
      screen.getByRole("menuitem", { name: "Download original" })
    ).toHaveAttribute(
      "href",
      "/api/files/download?fileName=2024-06-15%2F1-holiday.jpg"
    )
    expect(screen.getByRole("menuitem", { name: "Share link" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("menuitem", { name: "Add to collection" }))

    expect(
      await screen.findByRole("heading", { name: "Add to collection" })
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Trip" })).toBeInTheDocument()
    })
  })

  test("hides overlay menus until hover or open", async () => {
    const { FileActions } = await import(
      "@/features/collections/components/file-actions"
    )
    const { container } = render(
      <div className="group/file">
        <FileActions fileName="2024-06-15/1-holiday.jpg" compact overlay />
      </div>
    )

    const menu = container.firstElementChild?.firstElementChild
    expect(menu).toHaveClass("opacity-0")

    fireEvent.click(
      screen.getByRole("button", { name: "Actions for holiday.jpg" })
    )
    expect(menu).toHaveClass("opacity-100")
  })
})
