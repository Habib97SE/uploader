import type { CollectionSummary } from "@/features/collections/lib/types"
import { listCollections } from "@/features/collections/server"
import type { StoredFile } from "@/features/files/lib/types"

export async function loadCollections(
  files: StoredFile[]
): Promise<
  | { collections: CollectionSummary[]; error?: undefined }
  | { collections?: undefined; error: string }
> {
  try {
    return { collections: await listCollections(files) }
  } catch (error) {
    console.error("Could not load collections", error)
    return { error: "Could not load collections" }
  }
}
