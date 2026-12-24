"use client"

import { CheckCircle2, LoaderCircle, RotateCcw, X, XCircle } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { UploadProgress } from "@/features/upload/components/upload-progress"
import { UploadThumbnail } from "@/features/upload/components/upload-thumbnail"
import { formatBytes } from "@/features/upload/lib/client"
import type { UploadItem, UploadStatus } from "@/features/upload/lib/types"

type UploadQueueItemProps = {
  item: UploadItem
  onRetry: (id: string) => void
  onRemove: (id: string) => void
}

export function UploadQueueItem({
  item,
  onRetry,
  onRemove,
}: UploadQueueItemProps) {
  const canRemove = item.status !== "uploading"

  return (
    <div className="flex items-start gap-3">
      <UploadThumbnail file={item.file} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="truncate font-medium">{item.file.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatBytes(item.file.size)}
            </p>
            {item.storedName ? (
              <p className="truncate text-xs text-muted-foreground">
                {item.storedName}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <StatusBadge status={item.status} />
            {canRemove ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-10 touch-manipulation"
                aria-label={`Remove ${item.file.name}`}
                onClick={() => onRemove(item.id)}
              >
                <X />
              </Button>
            ) : null}
          </div>
        </div>

        {item.status !== "done" ? (
          <UploadProgress
            fileName={item.file.name}
            progress={item.progress}
            status={item.status}
          />
        ) : null}

        {item.error ? (
          <p className="text-xs text-destructive">{item.error}</p>
        ) : null}

        {item.status === "error" ? (
          <Button
            type="button"
            variant="outline"
            className="h-10 touch-manipulation"
            onClick={() => onRetry(item.id)}
          >
            <RotateCcw data-icon="inline-start" />
            Retry
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: UploadStatus }) {
  if (status === "done") {
    return (
      <Badge variant="secondary" className="border-none text-emerald-600">
        <CheckCircle2 />
        Saved
      </Badge>
    )
  }

  if (status === "error") {
    return (
      <Badge variant="destructive">
        <XCircle />
        Failed
      </Badge>
    )
  }

  if (status === "uploading") {
    return (
      <Badge>
        <LoaderCircle className="animate-spin" />
        Uploading
      </Badge>
    )
  }

  return <Badge variant="outline">Queued</Badge>
}
