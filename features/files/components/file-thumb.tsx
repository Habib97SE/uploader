"use client"

import { useState } from "react"
import { FileIcon, ImageIcon, VideoIcon } from "lucide-react"

import {
  isImageContent,
  isVideoContent,
  previewUrl,
} from "@/features/files/lib/display"
import type { StoredFile } from "@/features/upload/server/b2"

type FileThumbProps = {
  file: StoredFile
}

export function FileThumb({ file }: FileThumbProps) {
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
        className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-foreground/10"
      />
    )
  }

  return (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
      {isVideo ? (
        <VideoIcon className="size-5" />
      ) : isImage ? (
        <ImageIcon className="size-5" />
      ) : (
        <FileIcon className="size-5" />
      )}
    </span>
  )
}
