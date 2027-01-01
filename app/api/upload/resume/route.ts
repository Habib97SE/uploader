import { handleResumableUpload } from "@/features/upload/server/resumable"

export async function POST(request: Request) {
  return handleResumableUpload(request)
}
