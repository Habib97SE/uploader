import { AppHeader } from "@/components/app-header"
import { FilesSkeleton } from "@/features/files"
import { getBucketDisplayName } from "@/lib/bucket-name"

export default function FilesLoading() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader bucketName={getBucketDisplayName()} current="files" />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 pb-28 sm:px-6">
        <FilesSkeleton />
      </main>
    </div>
  )
}
