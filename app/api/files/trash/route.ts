import { requireApiSession } from "@/features/auth/server/dal"
import { assertSameOrigin, authErrorResponse, jsonError } from "@/features/auth/server/http"
import { FileDeleteError } from "@/features/files/server/errors"
import { AuthError } from "@/features/auth/server/errors"
import { listTrash, restoreTrash } from "@/features/trash/server/trash"

export async function GET() {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized
  return Response.json({ files: await listTrash() }, { headers: { "Cache-Control": "private, no-store" } })
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized
    const body = await request.json().catch(() => null)
    return Response.json(await restoreTrash(body?.fileName))
  } catch (error) {
    if (error instanceof FileDeleteError) return jsonError(error.message, error.status)
    if (error instanceof AuthError && error.message === "Invalid origin") return jsonError("Invalid origin", 403)
    return authErrorResponse(error, "Could not restore that file", 500)
  }
}
