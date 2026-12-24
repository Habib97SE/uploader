import { io } from "next/cache"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FileList } from "@/features/files/components/file-list"
import { FileStats } from "@/features/files/components/file-stats"
import { MonthRail } from "@/features/files/components/month-rail"
import {
  OnThisDayCard,
  todayMonthDay,
} from "@/features/files/components/on-this-day-card"
import { listMonthKeys } from "@/features/files/lib/display"
import { listB2Files } from "@/features/upload/server"
import type { StoredFile } from "@/features/upload/server/b2"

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

export async function FilesBrowser() {
  await io()
  const result = await loadFiles()

  if (result.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load files</AlertTitle>
        <AlertDescription>{result.error}</AlertDescription>
      </Alert>
    )
  }

  const files = result.files ?? []
  const monthDay = todayMonthDay()

  return (
    <div className="relative flex flex-col gap-4 pr-10">
      <OnThisDayCard files={files} monthDay={monthDay} />
      <FileStats files={files} />
      <Card>
        <CardHeader className="gap-1">
          <CardTitle>Backed up files</CardTitle>
          <CardDescription>Grouped by the day they were taken.</CardDescription>
        </CardHeader>
        <CardContent>
          <FileList files={files} />
        </CardContent>
      </Card>
      <MonthRail monthKeys={listMonthKeys(files)} />
    </div>
  )
}
