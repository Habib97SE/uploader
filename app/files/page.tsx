import { Suspense } from "react"
import Link from "next/link"

import { AppHeader } from "@/components/app-header"
import { MobileActionBar } from "@/components/mobile-action-bar"
import { Button } from "@/components/ui/button"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { FilesBrowser, FilesSkeleton } from "@/features/files"
import type { FileSearchParams } from "@/features/files/lib/filter"
import { getBucketDisplayName } from "@/lib/bucket-name"

type FilesPageProps = {
  searchParams?: Promise<FileSearchParams>
}

export default function FilesPage({ searchParams }: FilesPageProps = {}) {
  const bucketName = getBucketDisplayName()

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={<AppHeader current="files" />}>
        <RequireAuth>
          <AppHeader bucketName={bucketName} current="files" />
        </RequireAuth>
      </Suspense>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 pb-28 sm:gap-6 sm:px-6 sm:py-6 sm:pb-8">
        <p className="text-sm text-muted-foreground">
          Photos and videos already saved from this iPhone.
        </p>
        <Link href="/files/trash" className="text-sm underline">Open trash</Link>
        <Suspense fallback={<FilesSkeleton />}>
          <RequireAuth>
            <FilesBrowser searchParams={searchParams} />
          </RequireAuth>
        </Suspense>
      </main>
      <MobileActionBar>
        <Button
          className="h-12 w-full cursor-pointer text-base touch-manipulation"
          nativeButton={false}
          render={<Link href="/" />}
        >
          Back up more
        </Button>
      </MobileActionBar>
    </div>
  )
}
