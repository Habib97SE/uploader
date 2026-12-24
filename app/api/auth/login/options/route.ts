import { assertSameOrigin, getRequestIp, jsonError } from "@/features/auth/server/http"
import { assertAuthAllowed } from "@/features/auth/server/rate-limit"
import { createAuthenticationOptions } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await assertAuthAllowed(getRequestIp(request))
    const options = await createAuthenticationOptions()
    return Response.json(options)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not start sign-in"
    const status = message.includes("Too many") ? 429 : 400
    return jsonError(message, status)
  }
}
