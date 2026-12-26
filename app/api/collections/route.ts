import {
  handleCreateCollection,
  handleListCollections,
} from "@/features/collections/server"

export async function GET(request: Request) {
  return handleListCollections(request)
}

export async function POST(request: Request) {
  return handleCreateCollection(request)
}
