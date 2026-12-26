import { handleShareMedia } from "@/features/shares/server"

type ShareMediaContext = {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, context: ShareMediaContext) {
  const { id } = await context.params
  return handleShareMedia(id)
}
