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
    expect(screen.getByRole("menuitem", { name: "Share link" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("menuitem", { name: "Add to collection" }))

    expect(
      await screen.findByRole("heading", { name: "Add to collection" })
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Trip" })).toBeInTheDocument()
    })
  })
})
