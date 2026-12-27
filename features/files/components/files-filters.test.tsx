import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const replace = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/files",
}))

import { FilesFilters } from "@/features/files/components/files-filters"

beforeEach(() => {
  replace.mockReset()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("FilesFilters", () => {
  test("writes a debounced name query into the URL", () => {
    render(
      <FilesFilters
        filters={{ query: "", type: "all", year: "all" }}
        years={["2026", "2024"]}
      />
    )

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "holiday" },
    })
    expect(replace).not.toHaveBeenCalled()

    vi.advanceTimersByTime(200)
    expect(replace).toHaveBeenCalledWith("/files?q=holiday", { scroll: false })
  })

  test("updates type and year immediately", () => {
    render(
      <FilesFilters
        filters={{ query: "holiday", type: "all", year: "all" }}
        years={["2024"]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Photos" }))
    expect(replace).toHaveBeenCalledWith("/files?q=holiday&type=photo", {
      scroll: false,
    })

    fireEvent.change(screen.getByLabelText("Year"), {
      target: { value: "2024" },
    })
    expect(replace).toHaveBeenCalledWith(
      "/files?q=holiday&type=photo&year=2024",
      { scroll: false }
    )
  })

  test("clears every filter", () => {
    render(
      <FilesFilters
        filters={{ query: "holiday", type: "photo", year: "2024" }}
        years={["2024"]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }))
    expect(replace).toHaveBeenCalledWith("/files", { scroll: false })
    expect(screen.getByLabelText("Name")).toHaveValue("")
  })

  test("keeps a later year change after clearing type", () => {
    render(
      <FilesFilters
        filters={{ query: "", type: "video", year: "all" }}
        years={["2024"]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }))
    fireEvent.change(screen.getByLabelText("Year"), {
      target: { value: "2024" },
    })

    expect(replace).toHaveBeenLastCalledWith("/files?year=2024", {
      scroll: false,
    })
  })

  test("keeps the current view when filters change", () => {
    render(
      <FilesFilters
        filters={{ query: "", type: "all", year: "all" }}
        years={["2024"]}
        view="grid"
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Photos" }))
    expect(replace).toHaveBeenCalledWith("/files?type=photo&view=grid", {
      scroll: false,
    })
  })

  test("writes a name query even if the input value changed without React state", () => {
    render(
      <FilesFilters
        filters={{ query: "", type: "all", year: "all" }}
        years={["2024"]}
      />
    )

    const input = screen.getByLabelText("Name") as HTMLInputElement
    input.value = "holiday"
    vi.advanceTimersByTime(300)

    expect(replace).toHaveBeenCalledWith("/files?q=holiday", { scroll: false })
  })
})
