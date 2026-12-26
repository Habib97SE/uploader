import { handleDeleteFiles } from "@/features/files/server/http"

export async function POST(request: Request) {
  return handleDeleteFiles(request)
}
