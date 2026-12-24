import { assertSameOrigin, jsonError } from "@/features/auth/server/http"
import { createRegistrationOptions } from "@/features/auth/server/webauthn"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const options = await createRegistrationOptions()
    return Response.json(options)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not start passkey setup"
    const status = message === "Sign in required" ? 401 : 400
    return jsonError(message, status)
  }
}
