"use client"

import { useEffect, useState } from "react"
import { FileIcon, ImageIcon, VideoIcon } from "lucide-react"

import { isImageFile, isVideoFile } from "@/features/upload/lib/client"

type UploadThumbnailProps = {
  file: File
}

function PreviewFallback({
  isImage,
  isVideo,
}: {
  isImage: boolean
  isVideo: boolean
}) {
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

export function UploadThumbnail({ file }: UploadThumbnailProps) {
  const [url, setUrl] = useState<string | null>(null)
  const [previewFailed, setPreviewFailed] = useState(false)
  const isImage = isImageFile(file)
  const isVideo = isVideoFile(file)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    // Object URLs must be created after mount so Strict Mode remounts get a live blob.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- blob preview URL lifecycle
    setUrl(objectUrl)
    setPreviewFailed(false)

    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  if ((isImage || isVideo) && url && !previewFailed) {
    if (isImage) {
      return (
        // Local gallery previews use blob URLs, which next/image cannot optimize.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          onError={() => setPreviewFailed(true)}
          className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-foreground/10"
        />
      )
    }

    return (
      <video
        src={url}
        muted
        playsInline
        preload="metadata"
        onError={() => setPreviewFailed(true)}
        className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-foreground/10"
      />
    )
  }

  return <PreviewFallback isImage={isImage} isVideo={isVideo} />
}
