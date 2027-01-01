"use client"

import { useEffect, useRef } from "react"

import { MobileActionBar } from "@/components/mobile-action-bar"
import { Button } from "@/components/ui/button"
import { UploadDropzone } from "@/features/upload/components/upload-dropzone"
import { UploadQueue } from "@/features/upload/components/upload-queue"
import { PendingUploads } from "@/features/upload/components/pending-uploads"
import { useUploadQueue } from "@/features/upload/hooks/use-upload-queue"

export function UploadDashboard() {
  const inputRef = useRef<HTMLInputElement>(null)
  const { items, notice, enqueueFiles, retryItem, removeItem, clearFinished } =
    useUploadQueue()

  const isBusy = items.some(
    (item) => item.status === "queued" || item.status === "uploading"
  )

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = event.clipboardData?.files
      if (!files || files.length === 0) return
      enqueueFiles(files)
    }

    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [enqueueFiles])

  useEffect(() => {
    if (!isBusy || !("wakeLock" in navigator)) return

    let lock: WakeLockSentinel | null = null
    let cancelled = false

    const requestLock = () => {
      if (document.visibilityState !== "visible") return
      void navigator.wakeLock.request("screen").then((sentinel) => {
        if (cancelled) {
          void sentinel.release()
          return
        }
        lock = sentinel
      }).catch(() => {
        // iPhone Safari can deny wake lock when the tab is in the background.
      })
    }

    requestLock()
    document.addEventListener("visibilitychange", requestLock)

    return () => {
      cancelled = true
      document.removeEventListener("visibilitychange", requestLock)
      void lock?.release()
    }
  }, [isBusy])

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 pb-28 sm:gap-6 sm:px-6 sm:py-6 sm:pb-8">
        <p className="text-sm text-muted-foreground">
          Back up photos and videos from this iPhone to your private storage.
        </p>

        <UploadDropzone
          inputRef={inputRef}
          onFiles={enqueueFiles}
          notice={notice}
        />
        <UploadQueue
          items={items}
          onRetry={retryItem}
          onRemove={removeItem}
          onClearFinished={clearFinished}
        />
        {!isBusy ? <PendingUploads refreshKey={items.map(item => `${item.id}:${item.status}`).join(",")} onChoose={() => inputRef.current?.click()} /> : null}
      </main>

      <MobileActionBar>
        <Button
          type="button"
          className="h-12 w-full cursor-pointer text-base touch-manipulation"
          onClick={() => inputRef.current?.click()}
        >
          Choose photos & videos
        </Button>
      </MobileActionBar>
    </div>
  )
}
