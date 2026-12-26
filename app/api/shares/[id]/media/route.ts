import { handleShareMedia } from "@/features/shares/server"

type ShareMediaContext = {
  params: Promise<{ id: string }>
}

export async function GET(request: Request, context: ShareMediaContext) {
  const { id } = await context.params
  return handleShareMedia(id, request)
}

export async function HEAD(request: Request, context: ShareMediaContext) {
  const { id } = await context.params
  return handleShareMedia(id, request, { head: true })
}
