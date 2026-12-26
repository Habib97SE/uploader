import { handleUnlockShare } from "@/features/shares/server"

type ShareUnlockContext = {
  params: Promise<{ id: string }>
}

export async function POST(request: Request, context: ShareUnlockContext) {
  const { id } = await context.params
  return handleUnlockShare(id, request)
}
