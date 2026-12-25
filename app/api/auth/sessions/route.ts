import {
  assertSameOrigin,
  authErrorResponse,
  jsonError,
} from "@/features/auth/server/http"
import {
  destroySession,
  listSessions,
  requireActiveSession,
} from "@/features/auth/server/session"

export async function GET() {
  try {
    const session = await requireActiveSession()
    return Response.json({ sessions: await listSessions(session.idHash) })
  } catch (error) {
    return authErrorResponse(error, "Could not list sessions", 500)
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request)
    await requireActiveSession()

    const body = (await request.json()) as { id?: unknown } | null
    if (typeof body?.id !== "string" || !body.id) {
      return jsonError("Missing session id", 400)
    }
    if (!(await destroySession(body.id))) {
      return jsonError("That device is already signed out", 404)
    }
    return Response.json({ ok: true })
  } catch (error) {
    return authErrorResponse(error, "Could not sign out that device")
  }
}
