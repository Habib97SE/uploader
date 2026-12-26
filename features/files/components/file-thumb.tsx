"use client"

import { useState } from "react"

import { MediaFallback } from "@/components/media-fallback"
import {
  isImageContent,
  isVideoContent,
  previewUrl,
} from "@/features/files/lib/display"
import type { StoredFile } from "@/features/files/lib/types"

type FileThumbProps = {
  file: StoredFile
  className?: string
}

export function FileThumb({ file, className }: FileThumbProps) {
  const [failed, setFailed] = useState(false)
  const isImage = isImageContent(file)
  const isVideo = isVideoContent(file)

  if (isImage && !failed) {
    return (
      // Private bucket previews are served by our own route, not a public image host.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={previewUrl(file.fileName)}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={
          className ??
          "size-14 shrink-0 rounded-xl object-cover ring-1 ring-foreground/10"
        }
      />
    )
  }

  return (
    <MediaFallback
      isImage={isImage}
      isVideo={isVideo}
      className={
        className
          ? `flex items-center justify-center rounded-xl bg-primary/10 text-primary ${className}`
          : undefined
      }
    />
  )
}
