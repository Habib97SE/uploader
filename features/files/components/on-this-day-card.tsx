import Link from "next/link"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FileThumb } from "@/features/files/components/file-thumb"
import {
  filesOnMonthDay,
  formatMonthDayLabel,
  groupFilesByYear,
  monthDayKey,
} from "@/features/files/lib/display"
import type { StoredFile } from "@/features/upload/server/b2"

type OnThisDayCardProps = {
  files: StoredFile[]
  monthDay: string
}

export function OnThisDayCard({ files, monthDay }: OnThisDayCardProps) {
  const matches = filesOnMonthDay(files, monthDay)
  const years = groupFilesByYear(matches)
  const preview = matches.slice(0, 6)
  const dayLabel = formatMonthDayLabel(monthDay)

  return (
    <Link href={`/files/day/${monthDay}`} className="block touch-manipulation">
      <Card className="transition-colors hover:bg-primary/5">
        <CardHeader className="gap-1">
          <CardTitle>On this day</CardTitle>
          <CardDescription>
            {matches.length === 0
              ? `No photos or videos from ${dayLabel} yet.`
              : matches.length === 1
                ? `1 photo or video from ${dayLabel}.`
                : `${matches.length} photos and videos from ${dayLabel}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {preview.length > 0 ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {preview.map((file) => (
                <FileThumb key={file.fileId} file={file} />
              ))}
            </div>
          ) : null}
          {years.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              {years
                .map(
                  ([year, yearFiles]) =>
                    `${year}: ${yearFiles.length}`
                )
                .join(" · ")}
            </p>
          ) : null}
          <p className="text-sm font-medium text-primary">
            See all from {dayLabel}
          </p>
        </CardContent>
      </Card>
    </Link>
  )
}

export function todayMonthDay() {
  return monthDayKey(new Date())
}
