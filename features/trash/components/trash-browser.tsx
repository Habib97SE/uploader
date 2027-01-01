"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { displayFileName } from "@/features/files/lib/display"
import { filesFetch } from "@/features/files/lib/client"
import { formatBytes } from "@/lib/format-bytes"

type TrashItem = {
  fileName: string
  contentLength: number
  purgeAfter: number
  state: string
}

export function TrashBrowser({ files, now }: { files: TrashItem[]; now: number }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function restore(fileName: string) {
    setPending(true)
    setError(null)
    try {
      await filesFetch("/api/files/trash", { method: "POST", body: JSON.stringify({ fileName }) })
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not restore that file")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-4">
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {files.length === 0 ? <p className="py-10 text-center text-muted-foreground">Trash is empty.</p> : (
        <ul className="space-y-3">
          {files.map(file => {
            const days = Math.max(0, Math.ceil((file.purgeAfter - now) / 86_400_000))
            const canRestore = file.state === "trashed" && days > 0
            return (
              <li key={file.fileName} className="flex items-center justify-between gap-3 rounded-xl border p-4">
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-medium">{displayFileName(file.fileName)}</p>
                  <p className="text-xs text-muted-foreground">{formatBytes(file.contentLength)} · {canRestore ? `Deleted permanently in ${days} days` : "Waiting for permanent deletion"}</p>
                </div>
                <Button disabled={pending || !canRestore} variant="outline" onClick={() => void restore(file.fileName)} aria-label={`Restore ${displayFileName(file.fileName)}`}>Restore</Button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
