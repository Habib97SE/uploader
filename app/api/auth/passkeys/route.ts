import { requireApiSession } from "@/features/auth/server/dal"
import { listPublicPasskeys } from "@/features/auth/server/webauthn"

export async function GET() {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized
  return Response.json({ passkeys: await listPublicPasskeys() })
}
