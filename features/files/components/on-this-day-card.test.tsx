import { render, screen } from "@testing-library/react"
import { describe, expect, test } from "vitest"

import {
  OnThisDayCard,
  todayMonthDay,
} from "@/features/files/components/on-this-day-card"
import type { StoredFile } from "@/features/upload/server/b2"

function file(overrides: Partial<StoredFile> = {}): StoredFile {
  return {
    fileId: "id",
    fileName: "2024-07-04/1-holiday.jpg",
    contentType: "image/jpeg",
    contentLength: 100,
    uploadedAt: new Date(2024, 6, 4, 12, 0, 0).getTime(),
    takenAt: new Date(2024, 6, 4, 9, 0, 0).getTime(),
    ...overrides,
  }
}

describe("OnThisDayCard", () => {
  test("shows an empty state when nothing matches the day", () => {
    render(<OnThisDayCard files={[]} monthDay="07-04" />)

    expect(
      screen.getByText("No photos or videos from July 4 yet.")
    ).toBeInTheDocument()
    expect(screen.getByRole("link")).toHaveAttribute("href", "/files/day/07-04")
  })

  test("summarizes matching files across years", () => {
    render(
      <OnThisDayCard
        monthDay="07-04"
        files={[
          file({ fileId: "a", takenAt: new Date(2019, 6, 4, 10, 0, 0).getTime() }),
          file({ fileId: "b", takenAt: new Date(2024, 6, 4, 18, 0, 0).getTime() }),
          file({
            fileId: "c",
            takenAt: new Date(2024, 6, 5, 8, 0, 0).getTime(),
          }),
        ]}
      />
    )

    expect(
      screen.getByText("2 photos and videos from July 4.")
    ).toBeInTheDocument()
    expect(screen.getByText("2024: 1 · 2019: 1")).toBeInTheDocument()
  })

  test("todayMonthDay uses the local calendar day", () => {
    expect(todayMonthDay()).toMatch(/^\d{2}-\d{2}$/)
  })
})
