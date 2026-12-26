import { render, screen } from "@testing-library/react"
import { describe, expect, test } from "vitest"

import { CollectionGrid } from "@/features/collections/components/collection-grid"
import type { StoredFile } from "@/features/files/lib/types"

const photo: StoredFile = {
  fileId: "photo",
  fileName: "2024-06-15/1-holiday.jpg",
  contentType: "image/jpeg",
  contentLength: 2048,
  uploadedAt: 1,
  takenAt: 1,
}

describe("CollectionGrid", () => {
  test("shows an empty state", () => {
    render(<CollectionGrid collections={[]} files={[]} />)
    expect(
      screen.getByText(
        "No collections yet. Open a file menu and add it to a collection."
      )
    ).toBeInTheDocument()
  })

  test("links a folder tile to the collection page", () => {
    render(
      <CollectionGrid
        files={[photo]}
        collections={[
          {
            id: "col_12345678",
            name: "Trip",
            itemCount: 1,
            coverFileName: photo.fileName,
            createdAt: 1,
            updatedAt: 1,
          },
        ]}
      />
    )

    expect(screen.getByRole("link", { name: /Trip/ })).toHaveAttribute(
      "href",
      "/files/collections/col_12345678"
    )
    expect(screen.getByText("1 item")).toBeInTheDocument()
  })
})
