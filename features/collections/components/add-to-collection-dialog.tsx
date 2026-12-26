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
  fileName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function AddToCollectionDialog({
  fileName,
  open,
  onOpenChange,
}: AddToCollectionDialogProps) {
  const router = useRouter()
  const [collections, setCollections] = useState<CollectionMembership[]>([])
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!open) return

    let cancelled = false

    collectionsFetch(
      `/api/collections?fileName=${encodeURIComponent(fileName)}`
    )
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
  }, [fileName, open])

  async function addToCollection(collectionId: string) {
    setPending(true)
    setError(null)
    try {
      await collectionsFetch(`/api/collections/${collectionId}/items`, {
        method: "POST",
        body: JSON.stringify({ fileName }),
      })
      onOpenChange(false)
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not add that file"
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
      await collectionsFetch(`/api/collections/${data.collection.id}/items`, {
        method: "POST",
        body: JSON.stringify({ fileName }),
      })
      onOpenChange(false)
      router.refresh()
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
            Choose an existing collection or create a new one. This does not
            move the file in storage.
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
