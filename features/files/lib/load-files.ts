import type { StoredFile } from "@/features/files/lib/types"
import { listFiles } from "@/features/files/server"

export async function loadFiles(): Promise<
  | { files: StoredFile[]; error?: undefined }
  | { files?: undefined; error: string }
> {
  try {
    return { files: await listFiles() }
  } catch (error) {
    if (process.env.E2E_LISTING_FAILURE !== "1") {
      const detail = error instanceof Error ? error.message : "Unknown error"
      console.error(`Could not load files: ${detail}`)
    }
    return { error: "Could not load files" }
  }
}
