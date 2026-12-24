import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"

vi.mock("@/features/auth/components/require-auth", () => ({
  RequireAuth: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock("@/features/files", () => ({
  FilesBrowser: () => <div>Files browser</div>,
  FilesSkeleton: () => <div>Files skeleton</div>,
}))

afterEach(() => {
  delete process.env.BLACKBLAZE_BUCKET_NAME
})

describe("FilesPage", () => {
  test("shows the library chrome and gated browser", async () => {
    process.env.BLACKBLAZE_BUCKET_NAME = "gallery-backup"
    const { default: FilesPage } = await import("@/app/files/page")

    render(<FilesPage />)

    expect(
      screen.getByText("Photos and videos already saved from this iPhone.")
    ).toBeInTheDocument()
    expect(screen.getByText("gallery-backup")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Files" })).toHaveAttribute(
      "aria-current",
      "page"
    )
    expect(screen.getByText("Files browser")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Back up more" })).toHaveAttribute(
      "href",
      "/"
    )
  })
})
