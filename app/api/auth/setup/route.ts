import { assertSameOrigin, getRequestIp, jsonError } from "@/features/auth/server/http"
import {
  assertAuthAllowed,
  recordAuthAttempt,
} from "@/features/auth/server/rate-limit"
import { countPasskeys } from "@/features/auth/server/session"
import { grantSetupAccess } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const ip = getRequestIp(request)
    await assertAuthAllowed(ip)

    if ((await countPasskeys()) > 0) {
      return jsonError("This gallery is already set up", 400)
    }

    const body = (await request.json()) as { secret?: string }
    const granted = await grantSetupAccess(body.secret?.trim() || "")
    await recordAuthAttempt(ip, granted)

    if (!granted) {
      return jsonError("Setup secret is incorrect", 401)
    }

    return Response.json({ ok: true })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not start setup"
    const status = message.includes("Too many") ? 429 : 400
    return jsonError(message, status)
  }
}
