"use client"

import { FileThumb } from "@/features/files/components/file-thumb"
import {
  FileOpenLink,
  FilesLightboxProvider,
} from "@/features/files/components/files-lightbox"
import { displayFileName, formatUploadedAt } from "@/features/files/lib/display"
import type { PublicShareFile } from "@/features/shares/lib/types"
import { shareMediaPath, shareThumbPath } from "@/features/shares/lib/tokens"

type ShareCollectionBrowserProps = {
  token: string
  name: string
  files: PublicShareFile[]
  expiresAt: number | null
}

export function ShareCollectionBrowser({
  token,
  name,
  files,
  expiresAt,
}: ShareCollectionBrowserProps) {
  const previewSrc = (fileName: string) => shareMediaPath(token, fileName)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-lg font-semibold tracking-tight">
          {name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {files.length === 1
            ? "1 photo or video in this shared collection."
            : `${files.length} photos and videos in this shared collection.`}{" "}
          {expiresAt == null
            ? "This link does not expire."
            : `This link expires ${formatUploadedAt(expiresAt)}.`}
        </p>
      </div>
      {files.length === 0 ? (
        <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 px-4 py-10 text-center text-sm text-muted-foreground">
          This shared collection is empty.
        </div>
      ) : (
        <FilesLightboxProvider files={files} previewSrc={previewSrc}>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {files.map((file) => {
              const label = displayFileName(file.fileName)
              return (
                <li key={file.fileName}>
                  <FileOpenLink
                    file={file}
                    href={previewSrc(file.fileName)}
                    className="flex min-h-14 flex-col gap-1 rounded-xl p-0.5 touch-manipulation hover:bg-primary/5"
                  >
                    <span className="block aspect-square overflow-hidden rounded-xl bg-primary/5 ring-1 ring-foreground/10">
                      <FileThumb
                        file={file}
                        src={shareThumbPath(token, file.fileName)}
                        className="size-full rounded-xl object-cover [&_svg]:size-8"
                      />
                    </span>
                    <span className="truncate px-0.5 text-xs font-medium">
                      {label}
                    </span>
                  </FileOpenLink>
                </li>
              )
            })}
          </ul>
        </FilesLightboxProvider>
      )}
    </div>
  )
}
