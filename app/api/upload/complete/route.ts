import { handleUploadComplete } from "@/features/upload/server"

export const maxDuration = 60

export async function POST(request: Request) {
  return handleUploadComplete(request)
}
