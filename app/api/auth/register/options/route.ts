import {
  assertSameOrigin,
  authErrorResponse,
} from "@/features/auth/server/http"
import { createRegistrationOptions } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const options = await createRegistrationOptions()
    return Response.json(options)
  } catch (error) {
    return authErrorResponse(error, "Could not start passkey setup")
  }
}
