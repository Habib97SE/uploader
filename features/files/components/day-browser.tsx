import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FileList } from "@/features/files/components/file-list"
import { FilesFilters } from "@/features/files/components/files-filters"
import { FilesLoadError } from "@/features/files/components/files-load-error"
import {
  filesOnMonthDay,
  formatMonthDayLabel,
  groupFilesByYear,
  isValidMonthDay,
  listYearKeys,
} from "@/features/files/lib/display"
import {
  describeFilteredFiles,
  FILE_FILTER_EMPTY_MESSAGE,
  filterFiles,
  isFileFilterActive,
  parseFileFilters,
  type FileSearchParams,
} from "@/features/files/lib/filter"
import { loadFiles } from "@/features/files/lib/load-files"

type DayBrowserProps = {
  monthDay: string
  searchParams?: Promise<FileSearchParams> | FileSearchParams
}

export async function DayBrowser({
  monthDay,
  searchParams,
}: DayBrowserProps) {
  if (!isValidMonthDay(monthDay)) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Unknown day</AlertTitle>
        <AlertDescription>That day of the year is not valid.</AlertDescription>
      </Alert>
    )
  }

  const result = await loadFiles()

  if (result.error) {
    return <FilesLoadError message={result.error} />
  }

  const files = filesOnMonthDay(result.files ?? [], monthDay)
  const filters = parseFileFilters(searchParams ? await searchParams : {})
  const visibleFiles = filterFiles(files, filters)
  const years = groupFilesByYear(files)
  const dayLabel = formatMonthDayLabel(monthDay)
  const idleDescription =
    files.length === 0
      ? "No photos or videos from this day yet."
      : `${files.length} from this day across ${years.length} ${
          years.length === 1 ? "year" : "years"
        }.`

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle>{dayLabel}</CardTitle>
        <CardDescription>
          {describeFilteredFiles(
            visibleFiles.length,
            files.length,
            filters,
            idleDescription
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {files.length > 0 ? (
          <FilesFilters filters={filters} years={listYearKeys(files)} />
        ) : null}
        <FileList
          files={visibleFiles}
          grouping="year"
          emptyMessage={
            isFileFilterActive(filters)
              ? FILE_FILTER_EMPTY_MESSAGE
              : files.length === 0
                ? "No photos or videos from this day yet."
                : undefined
          }
        />
      </CardContent>
    </Card>
  )
}
