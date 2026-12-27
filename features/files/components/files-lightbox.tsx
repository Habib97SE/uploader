"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { ChevronLeft, ChevronRight, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { MediaFallback } from "@/components/media-fallback"
import {
  displayFileName,
  isImageContent,
  isVideoContent,
  previewUrl,
} from "@/features/files/lib/display"
import {
  neighborIndex,
  shouldOpenLightbox,
  swipeDirection,
} from "@/features/files/lib/lightbox"
import type { StoredFile } from "@/features/files/lib/types"

type LightboxFile = Pick<StoredFile, "fileName" | "contentType">

type FilesLightboxContextValue = {
  open: (fileName: string) => void
}

const FilesLightboxContext = createContext<FilesLightboxContextValue | null>(
  null
)

export function FilesLightboxProvider({
  files,
  children,
  previewSrc = previewUrl,
}: {
  files: LightboxFile[]
  children: ReactNode
  previewSrc?: (fileName: string) => string
}) {
  const [openName, setOpenName] = useState<string | null>(null)
  const index = openName
    ? files.findIndex((file) => file.fileName === openName)
    : -1
  const current = index >= 0 ? files[index] : null

  const open = useCallback((fileName: string) => {
    setOpenName(fileName)
  }, [])

  const close = useCallback(() => {
    setOpenName(null)
  }, [])

  const move = useCallback(
    (delta: number) => {
      setOpenName((currentName) => {
        if (!currentName) return currentName
        const currentIndex = files.findIndex(
          (file) => file.fileName === currentName
        )
        if (currentIndex < 0) return null
        return (
          files[neighborIndex(currentIndex, delta, files.length)]?.fileName ??
          null
        )
      })
    },
    [files]
  )

  useEffect(() => {
    if (!current) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowRight") {
        event.preventDefault()
        move(1)
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        move(-1)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [current, move])

  const value = useMemo(() => ({ open }), [open])

  return (
    <FilesLightboxContext.Provider value={value}>
      {children}
      <FilesLightbox
        files={files}
        file={current}
        index={index}
        onClose={close}
        onMove={move}
        previewSrc={previewSrc}
      />
    </FilesLightboxContext.Provider>
  )
}

export function FileOpenLink({
  file,
  className,
  children,
  href,
}: {
  file: LightboxFile
  className?: string
  children: ReactNode
  href?: string
}) {
  const lightbox = useContext(FilesLightboxContext)
  const name = displayFileName(file.fileName)

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!lightbox || !shouldOpenLightbox(event)) return
    event.preventDefault()
    lightbox.open(file.fileName)
  }

  return (
    <a
      href={href ?? previewUrl(file.fileName)}
      aria-label={`Open ${name}`}
      className={className}
      onClick={onClick}
    >
      {children}
    </a>
  )
}

function FilesLightbox({
  files,
  file,
  index,
  onClose,
  onMove,
  previewSrc,
}: {
  files: LightboxFile[]
  file: LightboxFile | null
  index: number
  onClose: () => void
  onMove: (delta: number) => void
  previewSrc: (fileName: string) => string
}) {
  const startRef = useRef<{ x: number; y: number } | null>(null)
  const open = Boolean(file)
  const name = file ? displayFileName(file.fileName) : ""
  const canPrevious = index > 0
  const canNext = index >= 0 && index < files.length - 1

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return
    if (
      event.target instanceof Element &&
      event.target.closest("video, button")
    ) {
      return
    }
    startRef.current = { x: event.clientX, y: event.clientY }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = startRef.current
    startRef.current = null
    if (!start) return
    const direction = swipeDirection(start, {
      x: event.clientX,
      y: event.clientY,
    })
    if (direction === "next") onMove(1)
    if (direction === "previous") onMove(-1)
  }

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/90" />
        <DialogPrimitive.Popup className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none">
          <div className="flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="truncate text-sm font-medium">
                {name}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-xs text-white/70">
                {index >= 0 ? `${index + 1} of ${files.length}` : "Gallery preview"}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 cursor-pointer text-white touch-manipulation hover:bg-white/10 hover:text-white"
                />
              }
            >
              <X className="size-5" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </div>
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-12 pb-[max(1rem,env(safe-area-inset-bottom))] touch-pan-y"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              startRef.current = null
            }}
          >
            {file ? (
              <LightboxMedia
                key={file.fileName}
                file={file}
                previewSrc={previewSrc}
              />
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute top-1/2 left-1 size-11 -translate-y-1/2 cursor-pointer text-white touch-manipulation hover:bg-white/10 hover:text-white disabled:opacity-30"
              aria-label="Previous file"
              disabled={!canPrevious}
              onClick={() => onMove(-1)}
            >
              <ChevronLeft className="size-6" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute top-1/2 right-1 size-11 -translate-y-1/2 cursor-pointer text-white touch-manipulation hover:bg-white/10 hover:text-white disabled:opacity-30"
              aria-label="Next file"
              disabled={!canNext}
              onClick={() => onMove(1)}
            >
              <ChevronRight className="size-6" />
            </Button>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function LightboxMedia({
  file,
  previewSrc,
}: {
  file: LightboxFile
  previewSrc: (fileName: string) => string
}) {
  const [failed, setFailed] = useState(false)
  const name = displayFileName(file.fileName)
  const src = previewSrc(file.fileName)
  const isImage = isImageContent(file)
  const isVideo = isVideoContent(file)

  if (isImage && !failed) {
    return (
      // Private bucket previews are served by our own route, not a public image host.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        className="max-h-full max-w-full object-contain"
      />
    )
  }

  if (isVideo && !failed) {
    return (
      <video
        src={src}
        controls
        playsInline
        onError={() => setFailed(true)}
        className="max-h-full w-full max-w-full bg-black"
      />
    )
  }

  return (
    <div className="flex flex-col items-center gap-3 text-white/80">
      <MediaFallback
        isImage={isImage}
        isVideo={isVideo}
        className="flex size-16 items-center justify-center rounded-xl bg-white/10 text-white"
      />
      <p className="text-sm">This file cannot be previewed here.</p>
      <a
        href={src}
        className="inline-flex h-11 items-center rounded-lg bg-white px-4 text-sm font-medium text-black"
      >
        Open preview
      </a>
    </div>
  )
}
