import { streamOwnerFile } from "@/features/files/server/stream-file"

export async function GET(request: Request) {
  return streamOwnerFile(request, "download")
}
