import { io } from "next/cache"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CollectionGrid, loadCollections } from "@/features/collections"
import { FileList } from "@/features/files/components/file-list"
import { FileStats } from "@/features/files/components/file-stats"
import { FilesLoadError } from "@/features/files/components/files-load-error"
import { MonthRail } from "@/features/files/components/month-rail"
import {
  OnThisDayCard,
  todayMonthDay,
} from "@/features/files/components/on-this-day-card"
import { listMonthKeys } from "@/features/files/lib/display"
import { loadFiles } from "@/features/files/lib/load-files"

export async function FilesBrowser() {
  await io()
  const result = await loadFiles()

  if (result.error) {
    return <FilesLoadError message={result.error} />
  }

  const files = result.files ?? []
  const monthDay = todayMonthDay()
  const collectionsResult = await loadCollections(files)

  return (
    <div className="relative flex flex-col gap-4 pr-10">
      <OnThisDayCard files={files} monthDay={monthDay} />
      <FileStats files={files} />
      <CollectionGrid
        collections={collectionsResult.collections ?? []}
        files={files}
        error={collectionsResult.error}
      />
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
