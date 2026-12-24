import type { RegistrationResponseJSON } from "@simplewebauthn/server"

import { assertSameOrigin, jsonError } from "@/features/auth/server/http"
import { verifyRegistration } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const body = (await request.json()) as RegistrationResponseJSON
    const result = await verifyRegistration(
      body,
      request.headers.get("user-agent")
    )
    return Response.json({ ok: true, recoveryCodes: result.recoveryCodes ?? null })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save that passkey"
    return jsonError(message, 400)
  }
}
