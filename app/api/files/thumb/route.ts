import { streamOwnerThumb } from "@/features/files/server/thumb"

export async function GET(request: Request) {
  return streamOwnerThumb(request)
}
