import { io } from "next/cache"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CollectionManageMenu } from "@/features/collections/components/collection-manage-menu"
import { filesInCollection, getCollection } from "@/features/collections/server"
import { CollectionError } from "@/features/collections/server/errors"
import type { CollectionDetail } from "@/features/collections/lib/types"
import { FileList } from "@/features/files/components/file-list"
import { FilesLoadError } from "@/features/files/components/files-load-error"
import { loadFiles } from "@/features/files/lib/load-files"
import type { StoredFile } from "@/features/files/lib/types"

type CollectionBrowserProps = {
  collectionId: string
}

async function loadCollectionView(collectionId: string): Promise<
  | { error: "files"; message: string }
  | { error: "missing" }
  | { error: "collection" }
  | { collection: CollectionDetail; members: StoredFile[] }
> {
  const filesResult = await loadFiles()

  if (filesResult.error) {
    return { error: "files", message: filesResult.error }
  }

  const files = filesResult.files ?? []

  try {
    const collection = await getCollection(collectionId, files)
    return {
      collection,
      members: filesInCollection(files, collection.fileNames),
    }
  } catch (error) {
    if (error instanceof CollectionError && error.status === 404) {
      return { error: "missing" }
    }

    console.error("Could not load collection", error)
    return { error: "collection" }
  }
}

export async function CollectionBrowser({
  collectionId,
}: CollectionBrowserProps) {
  await io()
  const result = await loadCollectionView(collectionId)

  if ("error" in result) {
    if (result.error === "files") {
      return <FilesLoadError message={result.message} />
    }
    if (result.error === "missing") {
      return (
        <Alert variant="destructive">
          <AlertTitle>Collection not found</AlertTitle>
          <AlertDescription>
            That collection is no longer available.
          </AlertDescription>
        </Alert>
      )
    }
    return <FilesLoadError message="Could not load that collection" />
  }

  const { collection, members } = result

  return (
    <Card>
      <CardHeader className="gap-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate">{collection.name}</CardTitle>
            <CardDescription>
              {members.length === 0
                ? "This collection is empty."
                : members.length === 1
                  ? "1 photo or video in this collection."
                  : `${members.length} photos and videos in this collection.`}
            </CardDescription>
          </div>
          <CollectionManageMenu
            collectionId={collection.id}
            name={collection.name}
          />
        </div>
      </CardHeader>
      <CardContent>
        <FileList
          files={members}
          grouping="date"
          collectionId={collection.id}
          emptyMessage="This collection is empty. Add photos or videos from the Files page."
        />
      </CardContent>
    </Card>
  )
}
