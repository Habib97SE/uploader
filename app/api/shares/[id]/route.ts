import { handleRevokeShare } from "@/features/shares/server"

type ShareRouteContext = {
  params: Promise<{ id: string }>
}

export async function DELETE(request: Request, context: ShareRouteContext) {
  const { id } = await context.params
  return handleRevokeShare(request, id)
}
