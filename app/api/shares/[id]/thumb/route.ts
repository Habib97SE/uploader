import { handleShareThumb } from "@/features/shares/server"

type ShareThumbContext = {
  params: Promise<{ id: string }>
}

export async function GET(request: Request, context: ShareThumbContext) {
  const { id } = await context.params
  return handleShareThumb(id, request)
}
