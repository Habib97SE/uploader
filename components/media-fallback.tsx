import { FileIcon, ImageIcon, VideoIcon } from "lucide-react"

export function MediaFallback({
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
