import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FileList } from "@/features/files/components/file-list"
import {
  filesOnMonthDay,
  formatMonthDayLabel,
  groupFilesByYear,
  isValidMonthDay,
} from "@/features/files/lib/display"
import { listB2Files } from "@/features/upload/server"
import type { StoredFile } from "@/features/upload/server/b2"

type DayBrowserProps = {
  monthDay: string
}

async function loadFiles(): Promise<
  { files: StoredFile[]; error?: undefined } | { files?: undefined; error: string }
> {
  try {
    return { files: await listB2Files() }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not load files",
    }
  }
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
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load files</AlertTitle>
        <AlertDescription>{result.error}</AlertDescription>
      </Alert>
    )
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
