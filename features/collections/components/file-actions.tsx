"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { EllipsisVertical } from "lucide-react"
import { cn } from "cn"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AddToCollectionDialog } from "@/features/collections/components/add-to-collection-dialog"
import { collectionsFetch } from "@/features/collections/lib/client"
import { displayFileName } from "@/features/files/lib/display"
import { downloadUrl } from "@/features/files/lib/download"
import { overlayControlClassName } from "@/features/files/components/files-selection"
import { ShareLinkDialog } from "@/features/shares"

type FileActionsProps = {
  fileName: string
  collectionId?: string
  compact?: boolean
  overlay?: boolean
}

export function FileActions({
  fileName,
  collectionId,
  compact = false,
  overlay = false,
}: FileActionsProps) {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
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

  async function setAsCover() {
    if (!collectionId) return
    setError(null)
    try {
      await collectionsFetch(`/api/collections/${collectionId}`, {
        method: "PATCH",
        body: JSON.stringify({ coverFileName: fileName }),
      })
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not set that collection cover"
      )
    }
  }

  return (
    <div
      className={cn(
        "flex shrink-0 flex-col items-end",
        overlay && overlayControlClassName,
        overlay && menuOpen && "pointer-events-auto opacity-100"
      )}
    >
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          aria-label={`Actions for ${label}`}
          className={
            overlay
              ? "inline-flex size-9 cursor-pointer items-center justify-center text-white touch-manipulation [filter:drop-shadow(0_0_1px_rgb(0_0_0_/_0.95))_drop-shadow(0_1px_3px_rgb(0_0_0_/_0.9))] hover:text-white"
              : compact
                ? "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground touch-manipulation hover:bg-muted hover:text-foreground"
                : "inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground touch-manipulation hover:bg-muted hover:text-foreground"
          }
        >
          <EllipsisVertical className={compact || overlay ? "size-4" : "size-5"} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-44">
          <DropdownMenuItem
            className="min-h-11 cursor-pointer px-2"
            nativeButton={false}
            render={
              <a
                href={downloadUrl(fileName)}
                download={displayFileName(fileName)}
              />
            }
          >
            Download original
          </DropdownMenuItem>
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
            <>
              <DropdownMenuItem
                className="min-h-11 cursor-pointer px-2"
                onClick={() => {
                  void setAsCover()
                }}
              >
                Use as cover
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11 cursor-pointer px-2"
                onClick={() => {
                  void removeFromCollection()
                }}
              >
                Remove from collection
              </DropdownMenuItem>
            </>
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
