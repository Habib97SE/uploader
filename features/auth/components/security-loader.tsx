import { SecurityPanel } from "@/features/auth/components/security-panel"
import { requireSession } from "@/features/auth/server/dal"
import { listSessions } from "@/features/auth/server/session"
import { listPublicPasskeys } from "@/features/auth/server/webauthn"

export async function SecurityLoader() {
  const { idHash } = await requireSession()
  const [passkeys, sessions] = await Promise.all([
    listPublicPasskeys(),
    listSessions(idHash),
  ])
  return <SecurityPanel initialPasskeys={passkeys} initialSessions={sessions} />
}
