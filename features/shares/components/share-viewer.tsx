import { io } from "next/cache"

import { displayFileName, formatUploadedAt } from "@/features/files/lib/display"
import { shareMediaPath } from "@/features/shares/lib/tokens"
import { resolvePublicShare } from "@/features/shares/server"
import { isImageMedia, isVideoMedia } from "@/lib/media"

type ShareViewerProps = {
  token: string
}

export async function ShareViewer({ token }: ShareViewerProps) {
  await io()
  const share = await resolvePublicShare(token)

  if (!share) {
    return (
      <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 px-4 py-10 text-center text-sm text-muted-foreground">
        This share link is no longer available.
      </div>
    )
  }

  const label = displayFileName(share.fileName)
  const mediaUrl = shareMediaPath(token)
  const isImage = isImageMedia(share.fileName, share.contentType)
  const isVideo = isVideoMedia(share.fileName, share.contentType)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-lg font-semibold tracking-tight">
          {label}
        </h1>
        <p className="text-sm text-muted-foreground">
          {share.expiresAt == null
            ? "This shared file does not expire."
            : `This link expires ${formatUploadedAt(share.expiresAt)}.`}
        </p>
      </div>
      {isImage ? (
        // Shared media is served by our own token-gated route, not a public image host.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaUrl}
          alt={label}
          className="max-h-[80vh] w-full rounded-xl object-contain ring-1 ring-foreground/10"
        />
      ) : isVideo ? (
        <video
          src={mediaUrl}
          controls
          playsInline
          className="max-h-[80vh] w-full rounded-xl bg-black ring-1 ring-foreground/10"
        />
      ) : (
        <a
          href={mediaUrl}
          className="inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Open file
        </a>
      )}
    </div>
  )
}
