import type { AuthenticationResponseJSON } from "@simplewebauthn/server"

import { requireApiSession } from "@/features/auth/server/dal"
import {
  assertSameOrigin,
  authErrorResponse,
  jsonError,
} from "@/features/auth/server/http"
import {
  listPublicPasskeys,
  removePasskey,
} from "@/features/auth/server/webauthn"

export async function GET() {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized
  return Response.json({ passkeys: await listPublicPasskeys() })
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    const body = (await request.json()) as {
      id?: unknown
      confirmation?: AuthenticationResponseJSON
    } | null
    if (typeof body?.id !== "string" || !body.id) {
      return jsonError("Missing passkey id", 400)
    }

    await removePasskey(body.id, body.confirmation)
    return Response.json({ ok: true })
  } catch (error) {
    return authErrorResponse(error, "Could not remove that passkey")
  }
}
