import { assertSameOrigin, jsonError } from "@/features/auth/server/http"
import {
  destroyAllSessions,
  destroyCurrentSession,
} from "@/features/auth/server/session"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const body = (await request.json().catch(() => ({}))) as { all?: boolean }
    if (body.all) {
      await destroyAllSessions()
    } else {
      await destroyCurrentSession()
    }
    return Response.json({ ok: true })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not sign out"
    return jsonError(message, 400)
  }
}
