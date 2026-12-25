import { render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

vi.mock("@/features/auth/components/require-auth", () => ({
  RequireAuth: () => <div>Auth gate</div>,
}))

vi.mock("@/features/files", () => ({
  DayBrowser: () => <div>Day browser</div>,
  FilesSkeleton: () => <div>Files skeleton</div>,
}))

describe("DayPage", () => {
  test("shows the day chrome and auth gate", async () => {
    const { default: DayPage } = await import("@/app/files/day/[day]/page")

    render(<DayPage params={Promise.resolve({ day: "07-04" })} />)

    expect(
      screen.getByText("Photos and videos from this day across every year.")
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "All files" })).toHaveAttribute(
      "href",
      "/files"
    )
    // The bucket name and the files each sit behind their own gate.
    expect(screen.getAllByText("Auth gate")).toHaveLength(2)
    expect(screen.queryByText("Day browser")).toBeNull()
  })
})
