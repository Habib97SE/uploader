import { render, screen } from "@testing-library/react"
import { describe, expect, test } from "vitest"

import { AppHeader } from "@/components/app-header"

describe("AppHeader", () => {
  test("marks the current section and shows the bucket name", () => {
    render(<AppHeader bucketName="gallery-backup" current="files" />)

    expect(screen.getByText("gallery-backup")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Files" })).toHaveAttribute(
      "aria-current",
      "page"
    )
    expect(screen.getByRole("link", { name: "Upload" })).not.toHaveAttribute(
      "aria-current"
    )
  })
})
