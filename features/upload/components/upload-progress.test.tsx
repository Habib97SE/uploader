import { render, screen } from "@testing-library/react"
import { describe, expect, test } from "vitest"

import { UploadProgress } from "@/features/upload/components/upload-progress"

describe("UploadProgress", () => {
  test("shows waiting state for queued files", () => {
    render(
      <UploadProgress fileName="holiday.jpg" progress={0} status="queued" />
    )

    expect(screen.getByText("Waiting")).toBeInTheDocument()
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0")
  })

  test("shows upload percentage while transferring", () => {
    render(
      <UploadProgress fileName="holiday.jpg" progress={40} status="uploading" />
    )

    expect(screen.getByText("Uploading 40%")).toBeInTheDocument()
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "40"
    )
  })

  test("shows a saving state at 100 percent", () => {
    render(
      <UploadProgress fileName="holiday.jpg" progress={100} status="uploading" />
    )

    expect(screen.getByText("Saving to storage")).toBeInTheDocument()
  })

  test("shows a failed state", () => {
    render(
      <UploadProgress fileName="holiday.jpg" progress={40} status="error" />
    )

    expect(screen.getByText("Failed")).toBeInTheDocument()
  })
})
