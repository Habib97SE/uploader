import type { AuthenticationResponseJSON } from "@simplewebauthn/server"

import {
  assertSameOrigin,
  authErrorResponse,
  getRequestIp,
} from "@/features/auth/server/http"
import {
  assertAuthAllowed,
  recordAuthAttempt,
} from "@/features/auth/server/rate-limit"
import { verifyAuthentication } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  const ip = getRequestIp(request)

  // Rejected here means no sign-in was attempted, so it must not count against
  // the IP. Otherwise any website could lock the owner out.
  try {
    assertSameOrigin(request)
    await assertAuthAllowed(ip)
  } catch (error) {
    return authErrorResponse(error, "Could not sign in", 401)
  }

  try {
    const body = (await request.json()) as AuthenticationResponseJSON
    await verifyAuthentication(body, request.headers.get("user-agent"))
    await recordAuthAttempt(ip, true)
    return Response.json({ ok: true })
  } catch (error) {
    await recordAuthAttempt(ip, false).catch(() => undefined)
    return authErrorResponse(error, "Could not sign in", 401)
  }
}
