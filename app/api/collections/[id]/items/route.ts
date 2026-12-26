import {
  handleAddCollectionItem,
  handleRemoveCollectionItem,
} from "@/features/collections/server"

type CollectionItemsRouteContext = {
  params: Promise<{ id: string }>
}

export async function POST(
  request: Request,
  context: CollectionItemsRouteContext
) {
  const { id } = await context.params
  return handleAddCollectionItem(request, id)
}

export async function DELETE(
  request: Request,
  context: CollectionItemsRouteContext
) {
  const { id } = await context.params
  return handleRemoveCollectionItem(request, id)
}
