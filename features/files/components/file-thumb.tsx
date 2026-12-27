"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"

import { MediaFallback } from "@/components/media-fallback"
import {
  isImageContent,
  isVideoContent,
  thumbUrl,
} from "@/features/files/lib/display"
import type { StoredFile } from "@/features/files/lib/types"

type FileThumbProps = {
  file: Pick<StoredFile, "fileName" | "contentType">
  className?: string
  src?: string
}

function subscribeNoop() {
  return () => {}
}

function clientLoadsImmediately() {
  return typeof IntersectionObserver === "undefined"
}

function serverLoadsImmediately() {
  return false
}

export function FileThumb({ file, className, src }: FileThumbProps) {
  const [failedName, setFailedName] = useState<string | null>(null)
  const [visibleName, setVisibleName] = useState<string | null>(null)
  const nodeRef = useRef<HTMLElement | null>(null)
  const isImage = isImageContent(file)
  const isVideo = isVideoContent(file)
  const failed = failedName === file.fileName
  const loadImmediately = useSyncExternalStore(
    subscribeNoop,
    clientLoadsImmediately,
    serverLoadsImmediately
  )
  const shouldLoad = loadImmediately || visibleName === file.fileName
  const imageClassName =
    className ??
    "size-14 shrink-0 rounded-xl object-cover ring-1 ring-foreground/10"

  useEffect(() => {
    if (!isImage || failed || shouldLoad) return

    const node = nodeRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleName(file.fileName)
          observer.disconnect()
        }
      },
      { rootMargin: "400px 0px" }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [failed, file.fileName, isImage, shouldLoad])

  if (isImage && !failed) {
    if (!shouldLoad) {
      return (
        <span
          ref={(node) => {
            nodeRef.current = node
          }}
          aria-hidden="true"
          className={
            className
              ? `bg-primary/10 ${className}`
              : "size-14 shrink-0 rounded-xl bg-primary/10 ring-1 ring-foreground/10"
          }
        />
      )
    }

    return (
      // Private bucket thumbs are served by our own route, not a public image host.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src ?? thumbUrl(file.fileName)}
        alt=""
        onError={() => setFailedName(file.fileName)}
        className={imageClassName}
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
