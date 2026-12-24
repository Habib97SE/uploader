"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { UploadQueueItem } from "@/features/upload/components/upload-queue-item"
import type { UploadItem } from "@/features/upload/lib/types"

type UploadQueueProps = {
  items: UploadItem[]
  onRetry: (id: string) => void
  onRemove: (id: string) => void
  onClearFinished: () => void
}

export function UploadQueue({
  items,
  onRetry,
  onRemove,
  onClearFinished,
}: UploadQueueProps) {
  const done = items.filter((item) => item.status === "done").length
  const failed = items.filter((item) => item.status === "error").length
  const active = items.filter(
    (item) => item.status === "queued" || item.status === "uploading"
  ).length

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>This session</CardTitle>
            <CardDescription>
              {items.length === 0
                ? "Backed up photos and videos will show up here."
                : `${done} saved, ${active} in progress, ${failed} failed`}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 ? (
              <Badge variant="secondary">{items.length}</Badge>
            ) : null}
            {done > 0 ? (
              <Button
                type="button"
                variant="ghost"
                className="h-10 touch-manipulation"
                onClick={onClearFinished}
              >
                Clear saved
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 px-4 py-10 text-center text-sm text-muted-foreground">
            Nothing backed up yet. Choose photos or videos to start.
          </div>
        ) : (
          <ul className="space-y-4">
            {items.map((item, index) => (
              <li key={item.id} className="space-y-4">
                <UploadQueueItem
                  item={item}
                  onRetry={onRetry}
                  onRemove={onRemove}
                />
                {index < items.length - 1 ? <Separator /> : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
