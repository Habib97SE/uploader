"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { listCheckpoints, type UploadCheckpoint } from "@/features/upload/lib/checkpoints"
import { cancelUploadCheckpoint } from "@/features/upload/lib/client"

export function PendingUploads({ refreshKey, onChoose }: { refreshKey: string; onChoose: () => void }) {
  const [checkpoints, setCheckpoints] = useState<UploadCheckpoint[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let mounted = true
    void listCheckpoints().then(items => { if (mounted) setCheckpoints(items) })
    return () => { mounted = false }
  }, [refreshKey])

  async function cancel(checkpoint: UploadCheckpoint) {
    setPending(true)
    setError(null)
    try {
      await cancelUploadCheckpoint(checkpoint)
      setCheckpoints(current => current.filter(item => item.fingerprint !== checkpoint.fingerprint))
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not cancel upload") }
    finally { setPending(false) }
  }

  if (checkpoints.length === 0) return null
  return (
    <section className="space-y-3 rounded-xl border p-4" aria-label="Interrupted uploads">
      <h2 className="font-medium">Continue a backup</h2>
      <p className="text-sm text-muted-foreground">Choose the same files to continue interrupted videos from their saved parts. Keep this page open while uploading. Unfinished uploads expire after 7 days.</p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <ul className="space-y-2">
        {checkpoints.map(checkpoint => (
          <li key={checkpoint.fingerprint} className="flex items-center justify-between gap-2">
            <span className="truncate text-sm">{checkpoint.fileName}</span>
            <Button disabled={pending} variant="ghost" onClick={() => void cancel(checkpoint)} aria-label={`Cancel upload ${checkpoint.fileName}`}>Cancel</Button>
          </li>
        ))}
      </ul>
      <Button variant="outline" onClick={onChoose}>Choose files to continue</Button>
    </section>
  )
}
