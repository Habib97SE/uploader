import { Suspense } from "react"
import Link from "next/link"

import { AppHeader } from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { CollectionBrowser } from "@/features/collections"
import type { FileSearchParams } from "@/features/files/lib/filter"
import { getBucketDisplayName } from "@/lib/bucket-name"

type CollectionPageProps = {
  params: Promise<{ id: string }>
  searchParams?: Promise<FileSearchParams>
}

async function CollectionPageContent({
  params,
  searchParams,
}: CollectionPageProps) {
  const { id } = await params
  return <CollectionBrowser collectionId={id} searchParams={searchParams} />
}

export default function CollectionPage({
  params,
  searchParams,
}: CollectionPageProps) {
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
            Photos and videos in this collection.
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
        <Suspense
          fallback={
            <div className="rounded-xl bg-card p-4 text-sm text-muted-foreground ring-1 ring-foreground/10">
              Loading collection…
            </div>
          }
        >
          <RequireAuth>
            <CollectionPageContent
              params={params}
              searchParams={searchParams}
            />
          </RequireAuth>
        </Suspense>
      </main>
    </div>
  )
}
