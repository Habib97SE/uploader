import { handleUploadPart } from "@/features/upload/server"

export async function POST(request: Request) {
  return handleUploadPart(request)
}
