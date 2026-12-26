import "server-only"

import { requireApiSession } from "@/features/auth/server/dal"
import {
  assertSameOrigin,
  authErrorResponse,
  jsonError,
} from "@/features/auth/server/http"
import { AuthError } from "@/features/auth/server/errors"
import { deleteGalleryFiles } from "@/features/files/server/delete-files"
import { FileDeleteError } from "@/features/files/server/errors"

function fileDeleteErrorResponse(error: unknown, fallback: string) {
  if (error instanceof FileDeleteError) {
    return jsonError(error.message, error.status)
  }
  if (error instanceof AuthError && error.message === "Invalid origin") {
    return jsonError("Invalid origin", 403)
  }
  return authErrorResponse(error, fallback)
}

export async function handleDeleteFiles(request: Request) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    let body: Record<string, unknown> | null
    try {
      body = (await request.json()) as Record<string, unknown> | null
    } catch {
      throw new FileDeleteError("Invalid JSON")
    }

    return Response.json(await deleteGalleryFiles(body?.fileNames))
  } catch (error) {
    return fileDeleteErrorResponse(error, "Could not delete those files")
  }
}
