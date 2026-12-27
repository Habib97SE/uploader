"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { collectionsFetch } from "@/features/collections/lib/client"
import type { CollectionMembership } from "@/features/collections/lib/types"

type AddToCollectionDialogProps = {
  fileName?: string
  fileNames?: string[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded?: () => void
}

function selectedFileNames(fileName?: string, fileNames?: string[]) {
  if (fileNames && fileNames.length > 0) return fileNames
  return fileName ? [fileName] : []
}

function membershipUrl(fileNames: string[]) {
  const params = new URLSearchParams()
  for (const fileName of fileNames) {
    params.append("fileName", fileName)
  }
  return `/api/collections?${params.toString()}`
}

export function AddToCollectionDialog({
  fileName,
  fileNames,
  open,
  onOpenChange,
  onAdded,
}: AddToCollectionDialogProps) {
  const router = useRouter()
  const selected = selectedFileNames(fileName, fileNames)
  const selectedKey = selected.join("\0")
  const names = selectedKey ? selectedKey.split("\0") : []
  const [collections, setCollections] = useState<CollectionMembership[]>([])
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [loading, setLoading] = useState(true)
  const many = names.length > 1

  useEffect(() => {
    if (!open || selectedKey.length === 0) return

    let cancelled = false

    collectionsFetch(membershipUrl(selectedKey.split("\0")))
      .then(async (response) => {
        const data = (await response.json()) as {
          collections: CollectionMembership[]
        }
        if (!cancelled) setCollections(data.collections)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load collections"
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, selectedKey])

  async function addSelected(collectionId: string) {
    await collectionsFetch(`/api/collections/${collectionId}/items`, {
      method: "POST",
      body: JSON.stringify(
        names.length === 1 ? { fileName: names[0] } : { fileNames: names }
      ),
    })
  }

  async function finishAdd() {
    onOpenChange(false)
    onAdded?.()
    router.refresh()
  }

  async function addToCollection(collectionId: string) {
    setPending(true)
    setError(null)
    try {
      await addSelected(collectionId)
      await finishAdd()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : many
            ? "Could not add those files"
            : "Could not add that file"
      )
    } finally {
      setPending(false)
    }
  }

  async function createAndAdd() {
    setPending(true)
    setError(null)
    try {
      const created = await collectionsFetch("/api/collections", {
        method: "POST",
        body: JSON.stringify({ name }),
      })
      const data = (await created.json()) as { collection: { id: string } }
      await addSelected(data.collection.id)
      await finishAdd()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not create that collection"
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add to collection</DialogTitle>
          <DialogDescription>
            {many
              ? "Choose an existing collection or create a new one. This does not move the files in storage."
              : "Choose an existing collection or create a new one. This does not move the file in storage."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading collections…</p>
          ) : collections.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No collections yet. Create one below.
            </p>
          ) : (
            <ul className="max-h-56 space-y-1 overflow-y-auto">
              {collections.map((collection) => (
                <li key={collection.id}>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full cursor-pointer justify-between touch-manipulation"
                    disabled={pending || collection.containsFile}
                    onClick={() => addToCollection(collection.id)}
                  >
                    <span className="truncate">{collection.name}</span>
                    {collection.containsFile ? (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Check className="size-4" />
                        Added
                      </span>
                    ) : null}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault()
              void createAndAdd()
            }}
          >
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="New collection name"
              maxLength={60}
              className="h-11"
              aria-label="New collection name"
            />
            <Button
              type="submit"
              className="h-11 cursor-pointer touch-manipulation"
              disabled={pending || name.trim().length === 0}
            >
              Create and add
            </Button>
          </form>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
