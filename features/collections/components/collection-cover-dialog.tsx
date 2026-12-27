"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { collectionsFetch } from "@/features/collections/lib/client"
import { FileThumb } from "@/features/files/components/file-thumb"
import { displayFileName } from "@/features/files/lib/display"
import type { StoredFile } from "@/features/files/lib/types"

type CollectionCoverDialogProps = {
  collectionId: string
  coverFileName: string | null
  files: StoredFile[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CollectionCoverDialog({
  collectionId,
  coverFileName,
  files,
  open,
  onOpenChange,
}: CollectionCoverDialogProps) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function chooseCover(fileName: string | null) {
    setPending(true)
    setError(null)
    try {
      await collectionsFetch(`/api/collections/${collectionId}`, {
        method: "PATCH",
        body: JSON.stringify({ coverFileName: fileName }),
      })
      onOpenChange(false)
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not set that collection cover"
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Choose cover</DialogTitle>
          <DialogDescription>
            Pick the photo or video that should appear on the collection tile.
          </DialogDescription>
        </DialogHeader>
        {files.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Add a photo or video before choosing a cover.
          </p>
        ) : (
          <ul className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto">
            {files.map((file) => {
              const name = displayFileName(file.fileName)
              const selected = coverFileName === file.fileName
              return (
                <li key={file.fileName}>
                  <button
                    type="button"
                    className="flex min-h-14 w-full cursor-pointer flex-col gap-1 rounded-xl p-0.5 text-left touch-manipulation hover:bg-primary/5 disabled:opacity-60"
                    aria-pressed={selected}
                    aria-label={`Use ${name} as cover`}
                    disabled={pending}
                    onClick={() => {
                      void chooseCover(file.fileName)
                    }}
                  >
                    <span
                      className={`block aspect-square overflow-hidden rounded-xl bg-primary/5 ring-1 ${
                        selected ? "ring-primary" : "ring-foreground/10"
                      }`}
                    >
                      <FileThumb
                        file={file}
                        className="size-full rounded-xl object-cover [&_svg]:size-8"
                      />
                    </span>
                    <span className="truncate px-0.5 text-xs font-medium">
                      {name}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="h-11 cursor-pointer"
            disabled={pending || !coverFileName}
            onClick={() => {
              void chooseCover(null)
            }}
          >
            Use automatic cover
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
