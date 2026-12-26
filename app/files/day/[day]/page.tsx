import { Suspense } from "react"
import Link from "next/link"

import { AppHeader } from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { DayBrowser, FilesSkeleton } from "@/features/files"
import type { FileSearchParams } from "@/features/files/lib/filter"
import { getBucketDisplayName } from "@/lib/bucket-name"

type DayPageProps = {
  params: Promise<{ day: string }>
  searchParams?: Promise<FileSearchParams>
}

async function DayPageContent({ params, searchParams }: DayPageProps) {
  const { day } = await params
  return <DayBrowser monthDay={day} searchParams={searchParams} />
}

export default function DayPage({ params, searchParams }: DayPageProps) {
  const bucketName = getBucketDisplayName()

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={<AppHeader current="files" />}>
        <RequireAuth>
          <AppHeader bucketName={bucketName} current="files" />
        </RequireAuth>
      </Suspense>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 pb-28 sm:gap-6 sm:px-6 sm:py-6 sm:pb-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Photos and videos from this day across every year.
          </p>
          <Button
            variant="outline"
            className="h-10 shrink-0 cursor-pointer touch-manipulation"
            nativeButton={false}
            render={<Link href="/files" />}
          >
            All files
          </Button>
        </div>
        <Suspense fallback={<FilesSkeleton />}>
          <RequireAuth>
            <DayPageContent params={params} searchParams={searchParams} />
          </RequireAuth>
        </Suspense>
      </main>
    </div>
  )
}
