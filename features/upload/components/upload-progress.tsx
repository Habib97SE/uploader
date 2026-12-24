"use client"

import { cn } from "cn"

import type { UploadStatus } from "@/features/upload/lib/types"

type UploadProgressProps = {
  fileName: string
  progress: number
  status: UploadStatus
}

export function UploadProgress({
  fileName,
  progress,
  status,
}: UploadProgressProps) {
  const isQueued = status === "queued"
  const isUploading = status === "uploading"
  const isSaving = isUploading && progress >= 100
  const isDone = status === "done"
  const isError = status === "error"
  const width = isDone ? 100 : isQueued ? 8 : Math.max(progress, 4)

  const label = isQueued
    ? "Waiting"
    : isSaving
      ? "Saving to storage"
      : isUploading
        ? `Uploading ${progress}%`
        : isDone
          ? "Uploaded 100%"
          : "Failed"

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span
          className={cn(
            "font-medium",
            isUploading && "text-primary",
            isDone && "text-emerald-600",
            isError && "text-destructive",
            isQueued && "text-muted-foreground"
          )}
        >
          {label}
        </span>
        <span className="tabular-nums text-muted-foreground">
          {isQueued ? "0%" : `${isDone ? 100 : progress}%`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`Upload progress for ${fileName}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isQueued ? 0 : isDone ? 100 : progress}
        className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted"
      >
        {isQueued || isSaving ? (
          <div
            className={cn(
              "absolute inset-y-0 w-1/3 rounded-full",
              isQueued ? "bg-muted-foreground/40" : "bg-primary",
              "animate-upload-progress-slide"
            )}
          />
        ) : (
          <div
            className={cn(
              "relative h-full overflow-hidden rounded-full transition-[width] duration-300 ease-out",
              isUploading && "bg-primary",
              isDone && "bg-emerald-500",
              isError && "bg-destructive"
            )}
            style={{ width: `${width}%` }}
          >
            {isUploading ? (
              <span className="absolute inset-0 animate-upload-progress-shimmer bg-linear-to-r from-transparent via-white/45 to-transparent" />
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
