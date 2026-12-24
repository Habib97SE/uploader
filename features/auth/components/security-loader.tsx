import { SecurityPanel } from "@/features/auth/components/security-panel"
import { listPublicPasskeys } from "@/features/auth/server/webauthn"

export async function SecurityLoader() {
  const passkeys = await listPublicPasskeys()
  return <SecurityPanel initialPasskeys={passkeys} />
}
