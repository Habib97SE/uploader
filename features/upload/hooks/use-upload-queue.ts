"use client"

import { useCallback, useRef, useState } from "react"

import {
  createUploadItems,
  cancelUploadCheckpoint,
  RESUMABLE_UPLOAD_MIN_BYTES,
  splitMediaFiles,
  uploadWithProgress,
} from "@/features/upload/lib/client"
import { fileFingerprint, getCheckpoint } from "@/features/upload/lib/checkpoints"
import type { UploadItem } from "@/features/upload/lib/types"

const UPLOAD_CONCURRENCY = 5

export function useUploadQueue() {
  const itemsRef = useRef<UploadItem[]>([])
  const processingRef = useRef(false)
  const [items, setItems] = useState<UploadItem[]>([])
  const [notice, setNotice] = useState<string | null>(null)

  const updateItems = useCallback(
    (updater: (current: UploadItem[]) => UploadItem[]) => {
      const next = updater(itemsRef.current)
      itemsRef.current = next
      setItems(next)
    },
    []
  )

  const claimNextQueuedItem = useCallback(() => {
    const nextItem = itemsRef.current.find((item) => item.status === "queued")
    if (!nextItem) return null

    updateItems((current) =>
      current.map((item) =>
        item.id === nextItem.id
          ? { ...item, status: "uploading", progress: 0, error: undefined }
          : item
      )
    )

    return nextItem
  }, [updateItems])

  const uploadClaimedItem = useCallback(
    async (nextItem: UploadItem) => {
      try {
        const result = await uploadWithProgress(nextItem.file, (progress) => {
          updateItems((current) =>
            current.map((item) =>
              item.id === nextItem.id ? { ...item, progress } : item
            )
          )
        })

        updateItems((current) =>
          current.map((item) =>
            item.id === nextItem.id
              ? {
                  ...item,
                  status: "done",
                  progress: 100,
                  storedName: result.fileName,
                }
              : item
          )
        )
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Upload failed"
        updateItems((current) =>
          current.map((item) =>
            item.id === nextItem.id
              ? { ...item, status: "error", error: message }
              : item
          )
        )
      }
    },
    [updateItems]
  )

  const processQueue = useCallback(async () => {
    if (processingRef.current) return
    processingRef.current = true

    try {
      await Promise.all(
        Array.from({ length: UPLOAD_CONCURRENCY }, async () => {
          while (true) {
            const nextItem = claimNextQueuedItem()
            if (!nextItem) return
            await uploadClaimedItem(nextItem)
          }
        })
      )
    } finally {
      processingRef.current = false
      if (itemsRef.current.some((item) => item.status === "queued")) {
        void processQueue()
      }
    }
  }, [claimNextQueuedItem, uploadClaimedItem])

  const enqueueFiles = useCallback(
    (fileList: FileList | File[]) => {
      const { accepted, rejected } = splitMediaFiles(Array.from(fileList))

      if (rejected.length > 0) {
        setNotice(
          rejected.length === 1
            ? `${rejected[0]?.name ?? "That file"} is not a photo or video.`
            : `${rejected.length} files were skipped because they are not photos or videos.`
        )
      } else {
        setNotice(null)
      }

      if (accepted.length === 0) return

      updateItems((current) => {
        const sameFile = (left: File, right: File) => left.name === right.name && left.size === right.size && left.lastModified === right.lastModified
        const fresh = accepted.filter((file, index) => !accepted.slice(0, index).some(other => sameFile(file, other)) && !current.some(item => item.status !== "error" && sameFile(file, item.file)))
        return [...createUploadItems(fresh), ...current.filter(item => item.status !== "error" || !fresh.some(file => sameFile(file, item.file)))]
      })
      queueMicrotask(() => {
        void processQueue()
      })
    },
    [processQueue, updateItems]
  )

  const retryItem = useCallback(
    (id: string) => {
      updateItems((current) =>
        current.map((item) =>
          item.id === id
            ? { ...item, status: "queued", progress: 0, error: undefined }
            : item
        )
      )
      queueMicrotask(() => {
        void processQueue()
      })
    },
    [processQueue, updateItems]
  )

  const removeItem = useCallback(
    (id: string) => {
      const item = itemsRef.current.find(item => item.id === id)
      if (!item || item.status === "uploading") return
      const remove = () => updateItems(current => current.filter(candidate => candidate.id !== id))
      // Remove queued work synchronously before a worker can claim it.
      remove()
      if (item.file.size < RESUMABLE_UPLOAD_MIN_BYTES) return
      void (async () => {
        const checkpoint = await getCheckpoint(await fileFingerprint(item.file))
        if (checkpoint) await cancelUploadCheckpoint(checkpoint)
      })().catch(error => setNotice(error instanceof Error ? error.message : "Could not cancel that upload"))
    },
    [updateItems]
  )

  const clearFinished = useCallback(() => {
    updateItems((current) => current.filter((item) => item.status !== "done"))
  }, [updateItems])

  return {
    items,
    notice,
    enqueueFiles,
    retryItem,
    removeItem,
    clearFinished,
  }
}
