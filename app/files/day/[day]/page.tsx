import { Suspense } from "react"
import Link from "next/link"

import { AppHeader } from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { DayBrowser } from "@/features/files/components/day-browser"
import { FilesSkeleton } from "@/features/files"

type DayPageProps = {
  params: Promise<{ day: string }>
}

async function DayPageContent({ params }: DayPageProps) {
  const { day } = await params
  return <DayBrowser monthDay={day} />
}

export default function DayPage({ params }: DayPageProps) {
  const bucketName =
    process.env.BLACKBLAZE_BUCKET_NAME || "Backblaze B2"

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader bucketName={bucketName} current="files" />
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
            <DayPageContent params={params} />
          </RequireAuth>
        </Suspense>
      </main>
    </div>
  )
}
