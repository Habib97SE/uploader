import { FileActions } from "@/features/collections/components/file-actions"
import {
  FileOpenLink,
  FilesLightboxProvider,
} from "@/features/files/components/files-lightbox"
import {
  FileSelectCheckbox,
  FileSelectFrame,
} from "@/features/files/components/files-selection"
import { FileThumb } from "@/features/files/components/file-thumb"
import {
  displayFileName,
  filesInDisplayOrder,
  formatDateHeading,
  formatFileMoment,
  formatMonthHeading,
  groupFilesByDate,
  groupFilesByMonth,
  groupFilesByYear,
} from "@/features/files/lib/display"
import type { FileView } from "@/features/files/lib/filter"
import type { StoredFile } from "@/features/files/lib/types"
import { formatBytes } from "@/lib/format-bytes"

type FileListProps = {
  files: StoredFile[]
  grouping?: "month" | "year" | "date"
  collectionId?: string
  emptyMessage?: string
  view?: FileView
}

function FileRows({
  files,
  collectionId,
}: {
  files: StoredFile[]
  collectionId?: string
}) {
  return (
    <ul className="space-y-3">
      {files.map((file) => (
        <li key={file.fileId} className="flex items-start gap-1">
          <FileSelectFrame
            fileName={file.fileName}
            className="relative min-w-0 flex-1"
          >
            <FileSelectCheckbox
              fileName={file.fileName}
              className="top-1.5 left-1.5"
            />
            <FileOpenLink
              file={file}
              className="flex min-h-14 min-w-0 flex-1 items-start gap-3 rounded-xl p-1 touch-manipulation hover:bg-primary/5"
            >
              <FileThumb file={file} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-medium">
                  {displayFileName(file.fileName)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(file.contentLength)}
                </p>
                <p
                  className="text-xs text-muted-foreground"
                  suppressHydrationWarning
                >
                  {formatFileMoment(file)}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {file.fileName}
                </p>
              </div>
            </FileOpenLink>
          </FileSelectFrame>
          <FileActions fileName={file.fileName} collectionId={collectionId} />
        </li>
      ))}
    </ul>
  )
}

function FileTiles({
  files,
  collectionId,
}: {
  files: StoredFile[]
  collectionId?: string
}) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {files.map((file) => {
        const name = displayFileName(file.fileName)

        return (
          <li key={file.fileId} className="relative min-w-0">
            <FileSelectFrame fileName={file.fileName} className="relative">
              <FileOpenLink
                file={file}
                className="flex min-h-14 flex-col gap-1 rounded-xl p-0.5 touch-manipulation hover:bg-primary/5"
              >
                <span className="block aspect-square overflow-hidden rounded-xl bg-primary/5 ring-1 ring-foreground/10">
                  <FileThumb
                    file={file}
                    className="size-full rounded-xl object-cover [&_svg]:size-8"
                  />
                </span>
                <span className="truncate px-0.5 text-xs font-medium">{name}</span>
              </FileOpenLink>
              <FileSelectCheckbox
                fileName={file.fileName}
                className="top-1 left-1"
              />
              <div className="pointer-events-none absolute top-1 right-1 z-10">
                <FileActions
                  fileName={file.fileName}
                  collectionId={collectionId}
                  compact
                  overlay
                />
              </div>
            </FileSelectFrame>
          </li>
        )
      })}
    </ul>
  )
}

function FileItems({
  files,
  collectionId,
  view,
}: {
  files: StoredFile[]
  collectionId?: string
  view: FileView
}) {
  if (view === "grid") {
    return <FileTiles files={files} collectionId={collectionId} />
  }

  return <FileRows files={files} collectionId={collectionId} />
}

export function FileList({
  files,
  grouping = "month",
  collectionId,
  emptyMessage = "Nothing backed up yet. Upload photos or videos to see them here.",
  view = "list",
}: FileListProps) {
  if (files.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 px-4 py-10 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    )
  }

  return (
    <FilesLightboxProvider files={filesInDisplayOrder(files, grouping)}>
      <FileListGroups
        files={files}
        grouping={grouping}
        collectionId={collectionId}
        view={view}
      />
    </FilesLightboxProvider>
  )
}

function FileListGroups({
  files,
  grouping,
  collectionId,
  view,
}: {
  files: StoredFile[]
  grouping: "month" | "year" | "date"
  collectionId?: string
  view: FileView
}) {
  if (grouping === "year") {
    return (
      <div className="space-y-6">
        {groupFilesByYear(files).map(([year, yearFiles]) => (
          <section key={year} className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">{year}</h2>
            <FileItems
              files={yearFiles}
              collectionId={collectionId}
              view={view}
            />
          </section>
        ))}
      </div>
    )
  }

  if (grouping === "date") {
    return (
      <div className="space-y-6">
        {groupFilesByDate(files).map(([dateKey, groupedFiles]) => (
          <section key={dateKey} className="space-y-3">
            <h2
              className="text-sm font-medium text-muted-foreground"
              suppressHydrationWarning
            >
              {formatDateHeading(dateKey)}
            </h2>
            <FileItems
              files={groupedFiles}
              collectionId={collectionId}
              view={view}
            />
          </section>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {groupFilesByMonth(files).map(({ monthKey, days }) => (
        <section
          key={monthKey}
          id={`month-${monthKey}`}
          className="scroll-mt-36 space-y-5"
        >
          <h2 className="font-heading text-base font-semibold tracking-tight">
            {formatMonthHeading(monthKey)}
          </h2>
          {days.map(([dateKey, groupedFiles]) => (
            <div key={dateKey} className="space-y-3">
              <h3
                className="text-sm font-medium text-muted-foreground"
                suppressHydrationWarning
              >
                {formatDateHeading(dateKey)}
              </h3>
              <FileItems
                files={groupedFiles}
                collectionId={collectionId}
                view={view}
              />
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
