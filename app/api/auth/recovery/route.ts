import { requireApiSession } from "@/features/auth/server/dal"
import { assertSameOrigin, getRequestIp, jsonError } from "@/features/auth/server/http"
import {
  assertAuthAllowed,
  recordAuthAttempt,
} from "@/features/auth/server/rate-limit"
import {
  consumeRecoveryCode,
  replaceRecoveryCodes,
} from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  const ip = getRequestIp(request)

  try {
    assertSameOrigin(request)
    const body = (await request.json()) as {
      code?: string
      rotate?: boolean
    }

    if (body.rotate) {
      const unauthorized = await requireApiSession()
      if (unauthorized) return unauthorized
      const recoveryCodes = await replaceRecoveryCodes()
      return Response.json({ ok: true, recoveryCodes })
    }

    await assertAuthAllowed(ip)
    await consumeRecoveryCode(
      body.code || "",
      request.headers.get("user-agent")
    )
    await recordAuthAttempt(ip, true)
    return Response.json({ ok: true })
  } catch (error) {
    await recordAuthAttempt(ip, false).catch(() => undefined)
    const message =
      error instanceof Error ? error.message : "Could not use that recovery code"
    const status = message.includes("Too many") ? 429 : 401
    return jsonError(message, status)
  }
}
