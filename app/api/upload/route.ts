import { handleUpload } from "@/features/upload/server"

export const maxDuration = 300

export async function POST(request: Request) {
  return handleUpload(request)
}
