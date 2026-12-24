import { connection } from "next/server"

import { countPasskeys, getSession } from "@/features/auth/server/session"
import { hasSetupAccess } from "@/features/auth/server/webauthn"

export async function GET() {
  await connection()
  const [passkeyCount, session, setupAccess] = await Promise.all([
    countPasskeys(),
    getSession(),
    hasSetupAccess(),
  ])

  return Response.json({
    configured: passkeyCount > 0,
    signedIn: Boolean(session),
    setupAccess,
  })
}
