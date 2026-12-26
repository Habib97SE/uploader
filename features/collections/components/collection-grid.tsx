import Link from "next/link"
import { Folder } from "lucide-react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { CollectionSummary } from "@/features/collections/lib/types"
import { FileThumb } from "@/features/files/components/file-thumb"
import type { StoredFile } from "@/features/files/lib/types"

type CollectionGridProps = {
  collections: CollectionSummary[]
  files: StoredFile[]
  error?: string
}

export function CollectionGrid({
  collections,
  files,
  error,
}: CollectionGridProps) {
  const filesByName = new Map(files.map((file) => [file.fileName, file]))

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle>Collections</CardTitle>
        <CardDescription>
          Virtual folders for photos and videos. Files stay in the same place in
          storage.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : collections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 px-4 py-8 text-center text-sm text-muted-foreground">
            No collections yet. Open a file menu and add it to a collection.
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {collections.map((collection) => {
              const cover = collection.coverFileName
                ? filesByName.get(collection.coverFileName)
                : undefined

              return (
                <li key={collection.id}>
                  <Link
                    href={`/files/collections/${collection.id}`}
                    className="flex min-h-14 flex-col gap-2 rounded-xl p-1 touch-manipulation hover:bg-primary/5"
                  >
                    <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-primary/5 ring-1 ring-foreground/10">
                      {cover ? (
                        <FileThumb
                          file={cover}
                          className="size-full rounded-xl object-cover"
                        />
                      ) : (
                        <Folder className="size-8 text-primary" />
                      )}
                    </div>
                    <div className="min-w-0 px-1 pb-1">
                      <p className="truncate font-medium">{collection.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {collection.itemCount === 1
                          ? "1 item"
                          : `${collection.itemCount} items`}
                      </p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
