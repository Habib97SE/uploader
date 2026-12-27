import "server-only"

import { requireApiSession } from "@/features/auth/server/dal"
import {
  assertSameOrigin,
  authErrorResponse,
  jsonError,
} from "@/features/auth/server/http"
import {
  createCollection,
  deleteCollection,
  getCollection,
  listCollections,
  renameCollection,
  setCollectionCover,
} from "@/features/collections/server/collections"
import {
  addFilesToCollection,
  listCollectionMembership,
  removeFileFromCollection,
} from "@/features/collections/server/items"
import { CollectionError } from "@/features/collections/server/errors"
import { AuthError } from "@/features/auth/server/errors"

function collectionErrorResponse(error: unknown, fallback: string) {
  if (error instanceof CollectionError) {
    return jsonError(error.message, error.status)
  }
  if (error instanceof AuthError && error.message === "Invalid origin") {
    return jsonError("Invalid origin", 403)
  }
  return authErrorResponse(error, fallback)
}

async function readJson(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown> | null
  } catch {
    throw new CollectionError("Invalid JSON")
  }
}

export async function handleListCollections(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  try {
    const fileNames = new URL(request.url).searchParams.getAll("fileName")
    if (fileNames.length > 0) {
      return Response.json({
        collections: await listCollectionMembership(fileNames),
      })
    }
    return Response.json({ collections: await listCollections() })
  } catch (error) {
    return collectionErrorResponse(error, "Could not load collections")
  }
}

export async function handleCreateCollection(request: Request) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    const body = await readJson(request)
    const collection = await createCollection(body?.name)
    return Response.json({ collection }, { status: 201 })
  } catch (error) {
    return collectionErrorResponse(error, "Could not create that collection")
  }
}

export async function handleGetCollection(id: string) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  try {
    return Response.json({ collection: await getCollection(id) })
  } catch (error) {
    return collectionErrorResponse(error, "Could not load that collection")
  }
}

export async function handleRenameCollection(request: Request, id: string) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    const body = await readJson(request)
    const hasName = Boolean(body && "name" in body)
    const hasCover = Boolean(body && "coverFileName" in body)
    if (!hasName && !hasCover) {
      throw new CollectionError("Enter a collection name up to 60 characters")
    }

    let collection = hasName
      ? await renameCollection(id, body?.name)
      : await getCollection(id)
    if (hasCover) {
      collection = await setCollectionCover(id, body?.coverFileName)
    }
    return Response.json({ collection })
  } catch (error) {
    return collectionErrorResponse(
      error,
      "Could not update that collection"
    )
  }
}

export async function handleDeleteCollection(request: Request, id: string) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    await deleteCollection(id)
    return Response.json({ ok: true })
  } catch (error) {
    return collectionErrorResponse(error, "Could not delete that collection")
  }
}

export async function handleAddCollectionItem(request: Request, id: string) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    const body = await readJson(request)
    const collection = await addFilesToCollection(
      id,
      body?.fileNames ?? body?.fileName
    )
    return Response.json({ collection })
  } catch (error) {
    return collectionErrorResponse(error, "Could not add that file")
  }
}

export async function handleRemoveCollectionItem(request: Request, id: string) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    const body = await readJson(request)
    const collection = await removeFileFromCollection(id, body?.fileName)
    return Response.json({ collection })
  } catch (error) {
    return collectionErrorResponse(error, "Could not remove that file")
  }
}
