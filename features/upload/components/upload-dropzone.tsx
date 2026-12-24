"use client"

import { useId, useRef, useState, type RefObject } from "react"
import { Images, Upload } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { MEDIA_ACCEPT } from "@/features/upload/lib/client"

type UploadDropzoneProps = {
  inputRef: RefObject<HTMLInputElement | null>
  onFiles: (files: FileList | File[]) => void
  notice: string | null
}

export function UploadDropzone({
  inputRef,
  onFiles,
  notice,
}: UploadDropzoneProps) {
  const inputId = useId()
  const dragCount = useRef(0)
  const [isDragging, setIsDragging] = useState(false)

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle>Add from gallery</CardTitle>
        <CardDescription>
          Photos and videos only. Several items upload one after another.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={MEDIA_ACCEPT}
          multiple
          className="sr-only"
          onChange={(event) => {
            if (event.target.files) onFiles(event.target.files)
            event.target.value = ""
          }}
        />

        <label
          htmlFor={inputId}
          onDragEnter={(event) => {
            event.preventDefault()
            dragCount.current += 1
            setIsDragging(true)
          }}
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = "copy"
          }}
          onDragLeave={(event) => {
            event.preventDefault()
            dragCount.current = Math.max(0, dragCount.current - 1)
            if (dragCount.current === 0) setIsDragging(false)
          }}
          onDrop={(event) => {
            event.preventDefault()
            dragCount.current = 0
            setIsDragging(false)
            if (event.dataTransfer.files.length > 0) {
              onFiles(event.dataTransfer.files)
            }
          }}
          className={cn(
            "group flex min-h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-5 py-8 text-center transition-all touch-manipulation",
            isDragging
              ? "border-primary bg-primary/10 shadow-sm"
              : "border-primary/30 bg-primary/5 hover:border-primary hover:bg-primary/10 hover:shadow-sm"
          )}
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-primary/15 text-primary ring-1 ring-primary/20 transition-all duration-200 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground group-hover:shadow-md group-hover:ring-primary">
            <Images className="size-7" />
          </span>
          <span className="space-y-1">
            <span className="block text-base font-medium sm:hidden">
              {isDragging ? "Drop to upload" : "Tap to open your gallery"}
            </span>
            <span className="hidden text-base font-medium sm:block">
              {isDragging ? "Drop to upload" : "Drop photos and videos here"}
            </span>
            <span className="block text-sm text-muted-foreground sm:hidden">
              Choose photos and videos to back up
            </span>
            <span className="hidden text-sm text-muted-foreground sm:block">
              Or click to choose files, or paste a screenshot
            </span>
          </span>
        </label>

        <Button
          type="button"
          size="lg"
          className="hidden h-12 w-full cursor-pointer text-base touch-manipulation sm:inline-flex"
          onClick={() => inputRef.current?.click()}
        >
          <Upload data-icon="inline-start" />
          Choose photos & videos
        </Button>

        {notice ? (
          <p className="text-sm text-destructive" role="status">
            {notice}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
