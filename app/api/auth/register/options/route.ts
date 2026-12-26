import type { AuthenticationResponseJSON } from "@simplewebauthn/server"

import {
  assertSameOrigin,
  authErrorResponse,
  getRequestIp,
} from "@/features/auth/server/http"
import { assertAuthAllowed } from "@/features/auth/server/rate-limit"
import { createRegistrationOptions } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await assertAuthAllowed(getRequestIp(request))
    const body = (await request.json().catch(() => null)) as {
      confirmation?: AuthenticationResponseJSON
    } | null
    const options = await createRegistrationOptions(body?.confirmation)
    return Response.json(options)
  } catch (error) {
    return authErrorResponse(error, "Could not start passkey setup")
  }
}
