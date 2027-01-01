"use client"

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { useRouter } from "next/navigation"
import { Check, X } from "lucide-react"
import { cn } from "cn"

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
import { AddToCollectionDialog } from "@/features/collections/components/add-to-collection-dialog"
import { filesFetch } from "@/features/files/lib/client"
import { MAX_DELETE_FILES } from "@/features/files/lib/delete"
import { displayFileName } from "@/features/files/lib/display"
import {
  bulkDownloadUrl,
  downloadFileName,
} from "@/features/files/lib/download"

type FilesSelectionContextValue = {
  count: number
  isSelected: (fileName: string) => boolean
  toggle: (fileName: string) => void
  clear: () => void
}

const FilesSelectionContext = createContext<FilesSelectionContextValue | null>(
  null
)

export const overlayControlClassName =
  "opacity-0 pointer-events-none transition-opacity group-hover/file:pointer-events-auto group-hover/file:opacity-100 group-focus-within/file:pointer-events-auto group-focus-within/file:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100"

export function useOptionalFilesSelection() {
  return useContext(FilesSelectionContext)
}

export function FilesSelectionProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set())

  const toggle = useCallback((fileName: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(fileName)) {
        next.delete(fileName)
        return next
      }
      if (next.size >= MAX_DELETE_FILES) return current
      next.add(fileName)
      return next
    })
  }, [])

  const clear = useCallback(() => {
    setSelected(new Set())
  }, [])

  const value = useMemo<FilesSelectionContextValue>(
    () => ({
      count: selected.size,
      isSelected: (fileName) => selected.has(fileName),
      toggle,
      clear,
    }),
    [clear, selected, toggle]
  )

  return (
    <FilesSelectionContext.Provider value={value}>
      {children}
      <FileSelectionBar selected={[...selected]} />
    </FilesSelectionContext.Provider>
  )
}

export function FileSelectCheckbox({
  fileName,
  className,
}: {
  fileName: string
  className?: string
}) {
  const selection = useOptionalFilesSelection()
  if (!selection) return null

  const name = displayFileName(fileName)
  const checked = selection.isSelected(fileName)

  return (
    <label
      className={cn(
        "absolute z-10 flex size-8 cursor-pointer items-center justify-center touch-manipulation",
        overlayControlClassName,
        checked && "pointer-events-auto opacity-100",
        className
      )}
    >
      <input
        type="checkbox"
        className="peer absolute inset-0 z-10 cursor-pointer opacity-0"
        checked={checked}
        aria-label={`Select ${name}`}
        onChange={() => selection.toggle(fileName)}
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none flex size-[18px] items-center justify-center rounded-[4px] border-2 border-white",
          "shadow-[0_0_0_1px_rgba(0,0,0,0.55),0_1px_4px_rgba(0,0,0,0.8)]",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-white peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-black/40",
          checked && "bg-white text-black"
        )}
      >
        {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
    </label>
  )
}

export function FileSelectFrame({
  fileName,
  className,
  children,
}: {
  fileName: string
  className?: string
  children: ReactNode
}) {
  const selection = useOptionalFilesSelection()
  const selected = Boolean(selection?.isSelected(fileName))

  return (
    <div
      className={cn(
        "group/file",
        className,
        selected && "rounded-xl ring-2 ring-primary"
      )}
    >
      {children}
    </div>
  )
}

function FileSelectionBar({ selected }: { selected: string[] }) {
  const router = useRouter()
  const selection = useOptionalFilesSelection()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [dialogKey, setDialogKey] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const count = selected.length

  if (!selection || count === 0) return null

  const current = selection

  async function remove() {
    setPending(true)
    setError(null)
    try {
      await filesFetch("/api/files/delete", {
        method: "POST",
        body: JSON.stringify({ fileNames: selected }),
      })
      setConfirmOpen(false)
      current.clear()
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not delete those files"
      )
    } finally {
      setPending(false)
    }
  }

  const label = count === 1 ? "1 selected" : `${count} selected`

  return (
    <>
      <div className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 px-4 sm:bottom-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 rounded-xl border bg-background/95 p-2 shadow-lg backdrop-blur-md sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 cursor-pointer touch-manipulation"
              aria-label="Clear selection"
              onClick={() => current.clear()}
            >
              <X className="size-5" />
            </Button>
            <p className="min-w-0 flex-1 text-sm font-medium">{label}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 cursor-pointer px-3 touch-manipulation sm:flex-none"
              onClick={() => {
                setDialogKey((value) => value + 1)
                setAddOpen(true)
              }}
            >
              Collection
            </Button>
            <Button
              variant="outline"
              className="h-11 flex-1 cursor-pointer px-3 touch-manipulation sm:flex-none"
              nativeButton={false}
              render={
                <a
                  href={bulkDownloadUrl(selected)}
                  download={downloadFileName(selected)}
                />
              }
            >
              Download
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-11 flex-1 cursor-pointer px-3 touch-manipulation sm:flex-none sm:px-4"
              onClick={() => {
                setError(null)
                setConfirmOpen(true)
              }}
            >
              Delete
            </Button>
          </div>
        </div>
      </div>
      <AddToCollectionDialog
        key={`add-${dialogKey}`}
        fileNames={selected}
        open={addOpen}
        onOpenChange={setAddOpen}
        onAdded={() => current.clear()}
      />
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {count === 1
                ? "Delete this file?"
                : `Delete ${count} files?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {count === 1
                ? "This photo or video moves to Trash for 30 days. You can restore it during that time. File share links will be turned off."
                : "These photos and videos move to Trash for 30 days. You can restore them during that time. File share links will be turned off."}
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
              {pending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
