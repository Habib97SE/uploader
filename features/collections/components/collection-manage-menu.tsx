"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { EllipsisVertical } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { collectionsFetch } from "@/features/collections/lib/client"
import { CollectionCoverDialog } from "@/features/collections/components/collection-cover-dialog"
import { ShareLinkDialog } from "@/features/shares"
import type { StoredFile } from "@/features/files/lib/types"

type CollectionManageMenuProps = {
  collectionId: string
  name: string
  coverFileName: string | null
  files: StoredFile[]
}

export function CollectionManageMenu({
  collectionId,
  name,
  coverFileName,
  files,
}: CollectionManageMenuProps) {
  const router = useRouter()
  const [renameOpen, setRenameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [coverOpen, setCoverOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [shareKey, setShareKey] = useState(0)
  const [nextName, setNextName] = useState(name)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function rename() {
    setPending(true)
    setError(null)
    try {
      await collectionsFetch(`/api/collections/${collectionId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: nextName }),
      })
      setRenameOpen(false)
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not rename that collection"
      )
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    setPending(true)
    setError(null)
    try {
      await collectionsFetch(`/api/collections/${collectionId}`, {
        method: "DELETE",
      })
      setDeleteOpen(false)
      router.push("/files")
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not delete that collection"
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Manage ${name}`}
          className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground touch-manipulation hover:bg-muted hover:text-foreground"
        >
          <EllipsisVertical className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-40">
          <DropdownMenuItem
            className="min-h-11 cursor-pointer px-2"
            onClick={() => {
              setNextName(name)
              setError(null)
              setRenameOpen(true)
            }}
          >
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11 cursor-pointer px-2"
            disabled={files.length === 0}
            onClick={() => {
              setCoverOpen(true)
            }}
          >
            Choose cover
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11 cursor-pointer px-2"
            onClick={() => {
              setShareKey((value) => value + 1)
              setShareOpen(true)
            }}
          >
            Share collection
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            className="min-h-11 cursor-pointer px-2"
            onClick={() => {
              setError(null)
              setDeleteOpen(true)
            }}
          >
            Delete collection
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename collection</DialogTitle>
            <DialogDescription>
              The photos and videos stay in this collection.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void rename()
            }}
          >
            <Input
              value={nextName}
              onChange={(event) => setNextName(event.target.value)}
              maxLength={60}
              className="h-11"
              aria-label="Collection name"
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <DialogFooter>
              <Button
                type="submit"
                className="h-11 cursor-pointer"
                disabled={pending || nextName.trim().length === 0}
              >
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <CollectionCoverDialog
        collectionId={collectionId}
        coverFileName={coverFileName}
        files={files}
        open={coverOpen}
        onOpenChange={setCoverOpen}
      />
      <ShareLinkDialog
        key={`share-collection-${shareKey}`}
        collectionId={collectionId}
        collectionName={name}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this collection?</AlertDialogTitle>
            <AlertDialogDescription>
              The collection is removed. Photos and videos stay in your gallery.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 cursor-pointer">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 cursor-pointer"
              disabled={pending}
              onClick={() => {
                void remove()
              }}
            >
              Delete collection
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
