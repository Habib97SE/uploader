import type { ReactNode } from "react"

import { requireSession } from "@/features/auth/server/dal"

export async function RequireAuth({ children }: { children: ReactNode }) {
  await requireSession()
  return children
}
