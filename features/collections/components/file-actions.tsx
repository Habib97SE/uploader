"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { EllipsisVertical } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AddToCollectionDialog } from "@/features/collections/components/add-to-collection-dialog"
import { collectionsFetch } from "@/features/collections/lib/client"
import { displayFileName } from "@/features/files/lib/display"
import { ShareLinkDialog } from "@/features/shares"

type FileActionsProps = {
  fileName: string
  collectionId?: string
}

export function FileActions({ fileName, collectionId }: FileActionsProps) {
  const router = useRouter()
  const [addOpen, setAddOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [dialogKey, setDialogKey] = useState(0)
  const [shareKey, setShareKey] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const label = displayFileName(fileName)

  async function removeFromCollection() {
    if (!collectionId) return
    setError(null)
    try {
      await collectionsFetch(`/api/collections/${collectionId}/items`, {
        method: "DELETE",
        body: JSON.stringify({ fileName }),
      })
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not remove that file"
      )
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-end">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${label}`}
          className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground touch-manipulation hover:bg-muted hover:text-foreground"
        >
          <EllipsisVertical className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-44">
          <DropdownMenuItem
            className="min-h-11 cursor-pointer px-2"
            onClick={() => {
              setDialogKey((value) => value + 1)
              setAddOpen(true)
            }}
          >
            Add to collection
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11 cursor-pointer px-2"
            onClick={() => {
              setShareKey((value) => value + 1)
              setShareOpen(true)
            }}
          >
            Share link
          </DropdownMenuItem>
          {collectionId ? (
            <DropdownMenuItem
              className="min-h-11 cursor-pointer px-2"
              onClick={() => {
                void removeFromCollection()
              }}
            >
              Remove from collection
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? (
        <p className="max-w-28 text-right text-xs text-destructive">{error}</p>
      ) : null}
      <AddToCollectionDialog
        key={`add-${dialogKey}`}
        fileName={fileName}
        open={addOpen}
        onOpenChange={setAddOpen}
      />
      <ShareLinkDialog
        key={`share-${shareKey}`}
        fileName={fileName}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
    </div>
  )
}
