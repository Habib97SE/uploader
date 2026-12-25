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
import {
  consumeRecoveryCode,
  rotateRecoveryCodes,
} from "@/features/auth/server/webauthn"

const FALLBACK = "Could not use that recovery code"

export async function POST(request: Request) {
  const ip = getRequestIp(request)
  let code = ""

  // Failures before a code is checked must not count against the IP.
  try {
    assertSameOrigin(request)
    const body = (await request.json()) as {
      code?: unknown
      rotate?: boolean
      confirmation?: AuthenticationResponseJSON
    }

    if (body.rotate) {
      const recoveryCodes = await rotateRecoveryCodes(body.confirmation)
      return Response.json({ ok: true, recoveryCodes })
    }

    await assertAuthAllowed(ip)
    code = typeof body.code === "string" ? body.code : ""
  } catch (error) {
    return authErrorResponse(error, FALLBACK, 401)
  }

  try {
    await consumeRecoveryCode(code, request.headers.get("user-agent"))
    await recordAuthAttempt(ip, true)
    return Response.json({ ok: true })
  } catch (error) {
    await recordAuthAttempt(ip, false).catch(() => undefined)
    return authErrorResponse(error, FALLBACK, 401)
  }
}
