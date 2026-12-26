import type { RegistrationResponseJSON } from "@simplewebauthn/server"

import {
  assertSameOrigin,
  authErrorResponse,
  getRequestIp,
} from "@/features/auth/server/http"
import {
  assertAuthAllowed,
  recordAuthAttempt,
} from "@/features/auth/server/rate-limit"
import { verifyRegistration } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  const ip = getRequestIp(request)

  try {
    assertSameOrigin(request)
    await assertAuthAllowed(ip)
  } catch (error) {
    return authErrorResponse(error, "Could not save that passkey")
  }

  try {
    const body = (await request.json()) as RegistrationResponseJSON
    const result = await verifyRegistration(
      body,
      request.headers.get("user-agent")
    )
    await recordAuthAttempt(ip, true)
    return Response.json({ ok: true, recoveryCodes: result.recoveryCodes ?? null })
  } catch (error) {
    await recordAuthAttempt(ip, false).catch(() => undefined)
    return authErrorResponse(error, "Could not save that passkey")
  }
}
