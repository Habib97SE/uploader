import { Suspense } from "react"
import Link from "next/link"

import { AppHeader } from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { FilesBrowser, FilesSkeleton } from "@/features/files"

export default function FilesPage() {
  const bucketName =
    process.env.BLACKBLAZE_BUCKET_NAME || "Backblaze B2"

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader bucketName={bucketName} current="files" />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 pb-28 sm:gap-6 sm:px-6 sm:py-6 sm:pb-8">
        <p className="text-sm text-muted-foreground">
          Photos and videos already saved from this iPhone.
        </p>
        <Suspense fallback={<FilesSkeleton />}>
          <RequireAuth>
            <FilesBrowser />
          </RequireAuth>
        </Suspense>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:hidden">
        <Button
          className="h-12 w-full cursor-pointer text-base touch-manipulation"
          nativeButton={false}
          render={<Link href="/" />}
        >
          Back up more
        </Button>
      </div>
    </div>
  )
}
