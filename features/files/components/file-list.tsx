import { FileThumb } from "@/features/files/components/file-thumb"
import {
  displayFileName,
  formatDateHeading,
  formatFileMoment,
  formatMonthHeading,
  groupFilesByDate,
  groupFilesByMonth,
  groupFilesByYear,
  previewUrl,
} from "@/features/files/lib/display"
import { formatBytes } from "@/features/upload/lib/client"
import type { StoredFile } from "@/features/upload/server/b2"

type FileListProps = {
  files: StoredFile[]
  grouping?: "month" | "year" | "date"
}

function FileRows({ files }: { files: StoredFile[] }) {
  return (
    <ul className="space-y-3">
      {files.map((file) => (
        <li key={file.fileId}>
          <a
            href={previewUrl(file.fileName)}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-14 items-start gap-3 rounded-xl p-1 touch-manipulation hover:bg-primary/5"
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
          </a>
        </li>
      ))}
    </ul>
  )
}

export function FileList({ files, grouping = "month" }: FileListProps) {
  if (files.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 px-4 py-10 text-center text-sm text-muted-foreground">
        Nothing backed up yet. Upload photos or videos to see them here.
      </div>
    )
  }

  if (grouping === "year") {
    return (
      <div className="space-y-6">
        {groupFilesByYear(files).map(([year, yearFiles]) => (
          <section key={year} className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">{year}</h2>
            <FileRows files={yearFiles} />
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
            <FileRows files={groupedFiles} />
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
              <FileRows files={groupedFiles} />
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
