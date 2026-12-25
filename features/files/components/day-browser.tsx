import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FileList } from "@/features/files/components/file-list"
import { FilesLoadError } from "@/features/files/components/files-load-error"
import {
  filesOnMonthDay,
  formatMonthDayLabel,
  groupFilesByYear,
  isValidMonthDay,
} from "@/features/files/lib/display"
import { loadFiles } from "@/features/files/lib/load-files"

type DayBrowserProps = {
  monthDay: string
}

export async function DayBrowser({ monthDay }: DayBrowserProps) {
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
  const years = groupFilesByYear(files)
  const dayLabel = formatMonthDayLabel(monthDay)

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle>{dayLabel}</CardTitle>
        <CardDescription>
          {files.length === 0
            ? "No photos or videos from this day yet."
            : `${files.length} from this day across ${years.length} ${
                years.length === 1 ? "year" : "years"
              }.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FileList files={files} grouping="year" />
      </CardContent>
    </Card>
  )
}
