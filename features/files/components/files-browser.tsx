import { io } from "next/cache"

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CollectionGrid, loadCollections } from "@/features/collections"
import { FileList } from "@/features/files/components/file-list"
import { FilesSelectionProvider } from "@/features/files/components/files-selection"
import { FileStats } from "@/features/files/components/file-stats"
import { FilesFilters } from "@/features/files/components/files-filters"
import { FilesLoadError } from "@/features/files/components/files-load-error"
import { FilesViewToggle } from "@/features/files/components/files-view-toggle"
import { MonthRail } from "@/features/files/components/month-rail"
import {
  OnThisDayCard,
  todayMonthDay,
} from "@/features/files/components/on-this-day-card"
import { listMonthKeys, listYearKeys } from "@/features/files/lib/display"
import {
  describeFilteredFiles,
  FILE_FILTER_EMPTY_MESSAGE,
  filterFiles,
  isFileFilterActive,
  parseFileFilters,
  parseFileView,
  type FileSearchParams,
} from "@/features/files/lib/filter"
import { loadFiles } from "@/features/files/lib/load-files"

type FilesBrowserProps = {
  searchParams?: Promise<FileSearchParams> | FileSearchParams
}

export async function FilesBrowser({ searchParams }: FilesBrowserProps = {}) {
  await io()
  const result = await loadFiles()

  if (result.error) {
    return <FilesLoadError message={result.error} />
  }

  const files = result.files ?? []
  const params = searchParams ? await searchParams : {}
  const filters = parseFileFilters(params)
  const view = parseFileView(params)
  const visibleFiles = filterFiles(files, filters)
  const monthDay = todayMonthDay()
  const collectionsResult = await loadCollections(files)

  return (
    <FilesSelectionProvider>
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
            <CardDescription>
              {describeFilteredFiles(
                visibleFiles.length,
                files.length,
                filters,
                "Grouped by the day they were taken."
              )}
            </CardDescription>
            {files.length > 0 ? (
              <CardAction>
                <FilesViewToggle view={view} filters={filters} />
              </CardAction>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {files.length > 0 ? (
              <FilesFilters
                filters={filters}
                years={listYearKeys(files)}
                view={view}
              />
            ) : null}
            <FileList
              files={visibleFiles}
              view={view}
              emptyMessage={
                isFileFilterActive(filters)
                  ? FILE_FILTER_EMPTY_MESSAGE
                  : undefined
              }
            />
          </CardContent>
        </Card>
        <MonthRail monthKeys={listMonthKeys(visibleFiles)} />
      </div>
    </FilesSelectionProvider>
  )
}
