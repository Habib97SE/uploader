import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { CollectionError } from "@/features/collections/server/errors"
import type { StoredFile } from "@/features/files/lib/types"

const listB2Files = vi.fn()
const getCollection = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}))

vi.mock("@/features/files/server", () => ({
  listB2Files: (...args: unknown[]) => listB2Files(...args),
}))

vi.mock("@/features/collections/server", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/collections/server")>()
  return {
    ...actual,
    getCollection: (...args: unknown[]) => getCollection(...args),
  }
})

const photo: StoredFile = {
  fileId: "photo",
  fileName: "2024-06-15/1-holiday.jpg",
  contentType: "image/jpeg",
  contentLength: 2048,
  uploadedAt: 1,
  takenAt: 1,
}

beforeEach(() => {
  listB2Files.mockReset()
  getCollection.mockReset()
})

describe("CollectionBrowser", () => {
  test("shows collection files", async () => {
    listB2Files.mockResolvedValue([photo])
    getCollection.mockResolvedValue({
      id: "col_12345678",
      name: "Trip",
      itemCount: 1,
      coverFileName: photo.fileName,
      createdAt: 1,
      updatedAt: 1,
      fileNames: [photo.fileName],
    })

    const { CollectionBrowser } = await import(
      "@/features/collections/components/collection-browser"
    )
    render(await CollectionBrowser({ collectionId: "col_12345678" }))

    expect(screen.getByText("Trip")).toBeInTheDocument()
    expect(screen.getByText("holiday.jpg")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Manage Trip" })
    ).toBeInTheDocument()
  })

  test("shows a not found state", async () => {
    listB2Files.mockResolvedValue([photo])
    getCollection.mockRejectedValue(
      new CollectionError("Collection not found", 404)
    )

    const { CollectionBrowser } = await import(
      "@/features/collections/components/collection-browser"
    )
    render(await CollectionBrowser({ collectionId: "missingid" }))

    expect(screen.getByText("Collection not found")).toBeInTheDocument()
  })
})
