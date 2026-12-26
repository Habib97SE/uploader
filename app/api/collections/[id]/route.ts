import {
  handleDeleteCollection,
  handleGetCollection,
  handleRenameCollection,
} from "@/features/collections/server"

type CollectionRouteContext = {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, context: CollectionRouteContext) {
  const { id } = await context.params
  return handleGetCollection(id)
}

export async function PATCH(request: Request, context: CollectionRouteContext) {
  const { id } = await context.params
  return handleRenameCollection(request, id)
}

export async function DELETE(request: Request, context: CollectionRouteContext) {
  const { id } = await context.params
  return handleDeleteCollection(request, id)
}
