import { handleUploadAuthorize } from "@/features/upload/server"

export async function POST(request: Request) {
  return handleUploadAuthorize(request)
}
