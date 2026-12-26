import type { StoredFile } from "@/features/files/lib/types"
import { listB2Files } from "@/features/files/server"

export async function loadFiles(): Promise<
  | { files: StoredFile[]; error?: undefined }
  | { files?: undefined; error: string }
> {
  try {
    return { files: await listB2Files() }
  } catch (error) {
    console.error("Could not load files", error)
    return { error: "Could not load files" }
  }
}
