import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"

vi.mock("@/features/auth/components/require-auth", () => ({
  RequireAuth: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock("@/features/upload", () => ({
  UploadDashboard: () => <div>Upload dashboard</div>,
}))

afterEach(() => {
  delete process.env.BLACKBLAZE_BUCKET_NAME
})

describe("Home", () => {
  test("gates the upload screen and shows the configured bucket", async () => {
    process.env.BLACKBLAZE_BUCKET_NAME = "gallery-backup"
    const { default: Home } = await import("@/app/page")

    render(<Home />)

    expect(screen.getByRole("heading", { name: "Gallery backup" })).toBeInTheDocument()
    expect(screen.getByText("gallery-backup")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Upload" })).toHaveAttribute(
      "aria-current",
      "page"
    )
    expect(screen.getByText("Upload dashboard")).toBeInTheDocument()
  })

  test("falls back to the default bucket label", async () => {
    const { default: Home } = await import("@/app/page")

    render(<Home />)

    expect(screen.getByText("Backblaze B2")).toBeInTheDocument()
  })
})
