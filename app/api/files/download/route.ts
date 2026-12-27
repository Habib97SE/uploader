import { streamOwnerDownload } from "@/features/files/server/stream-file"

export async function GET(request: Request) {
  return streamOwnerDownload(request)
}
