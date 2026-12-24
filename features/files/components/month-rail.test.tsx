import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, test, vi } from "vitest"

import { MonthRail } from "@/features/files/components/month-rail"

describe("MonthRail", () => {
  test("renders nothing when there are no months", () => {
    const { container } = render(<MonthRail monthKeys={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  test("jumps to a month section", () => {
    const scrollIntoView = vi.fn()
    const section = document.createElement("section")
    section.id = "month-2024-06"
    section.scrollIntoView = scrollIntoView
    document.body.appendChild(section)

    render(<MonthRail monthKeys={["2024-06"]} />)
    fireEvent.click(screen.getByRole("button", { name: "June 2024" }))

    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    })
    section.remove()
  })
})
