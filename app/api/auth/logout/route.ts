import { requireApiSession } from "@/features/auth/server/dal"
import {
  assertSameOrigin,
  authErrorResponse,
} from "@/features/auth/server/http"
import {
  destroyAllSessions,
  destroyCurrentSession,
} from "@/features/auth/server/session"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const body = (await request.json().catch(() => ({}))) as { all?: boolean }
    if (body?.all) {
      const unauthorized = await requireApiSession()
      if (unauthorized) return unauthorized
      await destroyAllSessions()
    } else {
      await destroyCurrentSession()
    }
    return Response.json({ ok: true })
  } catch (error) {
    return authErrorResponse(error, "Could not sign out")
  }
}
