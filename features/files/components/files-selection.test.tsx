import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"

const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/files",
}))

import { FileList } from "@/features/files/components/file-list"
import { FilesSelectionProvider } from "@/features/files/components/files-selection"
import type { StoredFile } from "@/features/files/lib/types"

afterEach(() => {
  vi.unstubAllGlobals()
  refresh.mockReset()
})

function file(overrides: Partial<StoredFile> = {}): StoredFile {
  return {
    fileId: "photo",
    fileName: "2024-06-15/1718452800000-holiday.jpg",
    contentType: "image/jpeg",
    contentLength: 2048,
    uploadedAt: new Date(2024, 5, 16, 12, 0, 0).getTime(),
    takenAt: new Date(2024, 5, 15, 9, 30, 0).getTime(),
    ...overrides,
  }
}

describe("FilesSelection", () => {
  test("selects files, shows the count, and clears with the X button", () => {
    render(
      <FilesSelectionProvider>
        <FileList
          files={[
            file(),
            file({
              fileId: "clip",
              fileName: "2024-06-16/1-clip.mp4",
              contentType: "video/mp4",
            }),
          ]}
        />
      </FilesSelectionProvider>
    )

    expect(screen.queryByText("1 selected")).not.toBeInTheDocument()
    expect(
      screen.getByRole("checkbox", { name: "Select holiday.jpg" }).closest("label")
    ).toHaveClass("opacity-0")

    fireEvent.click(screen.getByRole("checkbox", { name: "Select holiday.jpg" }))
    expect(screen.getByText("1 selected")).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Select holiday.jpg" })).toBeChecked()
    expect(
      screen.getByRole("checkbox", { name: "Select holiday.jpg" }).closest("label")
    ).toHaveClass("opacity-100")

    fireEvent.click(screen.getByRole("checkbox", { name: "Select clip.mp4" }))
    expect(screen.getByText("2 selected")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }))
    expect(screen.queryByText("2 selected")).not.toBeInTheDocument()
    expect(
      screen.getByRole("checkbox", { name: "Select holiday.jpg" })
    ).not.toBeChecked()
  })

  test("adds the selected files to a collection", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith("/api/collections?")) {
        return Response.json({
          collections: [
            { id: "col_12345678", name: "Trip", containsFile: false },
          ],
        })
      }
      return Response.json({ collection: { id: "col_12345678" } })
    })
    vi.stubGlobal("fetch", fetchMock)

    render(
      <FilesSelectionProvider>
        <FileList
          files={[
            file(),
            file({
              fileId: "clip",
              fileName: "2024-06-16/1-clip.mp4",
              contentType: "video/mp4",
            }),
          ]}
        />
      </FilesSelectionProvider>
    )

    fireEvent.click(screen.getByRole("checkbox", { name: "Select holiday.jpg" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Select clip.mp4" }))
    fireEvent.click(screen.getByRole("button", { name: "Collection" }))

    expect(
      await screen.findByRole("heading", { name: "Add to collection" })
    ).toBeInTheDocument()
    fireEvent.click(await screen.findByRole("button", { name: "Trip" }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/collections/col_12345678/items",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            fileNames: [
              "2024-06-15/1718452800000-holiday.jpg",
              "2024-06-16/1-clip.mp4",
            ],
          }),
        })
      )
    })
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled()
    })
    expect(screen.queryByText("2 selected")).not.toBeInTheDocument()
  })

  test("downloads one selected original or a zip of several", () => {
    render(
      <FilesSelectionProvider>
        <FileList
          files={[
            file(),
            file({
              fileId: "clip",
              fileName: "2024-06-16/1-clip.mp4",
              contentType: "video/mp4",
            }),
          ]}
        />
      </FilesSelectionProvider>
    )

    fireEvent.click(screen.getByRole("checkbox", { name: "Select holiday.jpg" }))
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "href",
      "/api/files/download?fileName=2024-06-15%2F1718452800000-holiday.jpg"
    )

    fireEvent.click(screen.getByRole("checkbox", { name: "Select clip.mp4" }))
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "href",
      "/api/files/download?fileName=2024-06-15%2F1718452800000-holiday.jpg&fileName=2024-06-16%2F1-clip.mp4"
    )
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "download",
      "gallery-backup.zip"
    )
  })

  test("deletes the selected files after confirmation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ deleted: 1 }))
    vi.stubGlobal("fetch", fetchMock)

    render(
      <FilesSelectionProvider>
        <FileList files={[file()]} />
      </FilesSelectionProvider>
    )

    fireEvent.click(screen.getByRole("checkbox", { name: "Select holiday.jpg" }))
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/files/delete",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            fileNames: ["2024-06-15/1718452800000-holiday.jpg"],
          }),
        })
      )
    })
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled()
    })
  })
})
