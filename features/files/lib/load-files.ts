import type { StoredFile } from "@/features/files/lib/types"
import { listFiles } from "@/features/files/server"

export async function loadFiles(): Promise<
  | { files: StoredFile[]; error?: undefined }
  | { files?: undefined; error: string }
> {
  try {
    return { files: await listFiles() }
  } catch (error) {
    console.error("Could not load files", error)
    return { error: "Could not load files" }
  }
}
