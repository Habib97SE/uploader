import {
  assertSameOrigin,
  authErrorResponse,
  getRequestIp,
} from "@/features/auth/server/http"
import { assertAuthAllowed } from "@/features/auth/server/rate-limit"
import { createAuthenticationOptions } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await assertAuthAllowed(getRequestIp(request))
    const options = await createAuthenticationOptions()
    return Response.json(options)
  } catch (error) {
    return authErrorResponse(error, "Could not start sign-in")
  }
}
