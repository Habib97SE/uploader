import "server-only"

import { getAuthDb } from "@/features/auth/server/db"
import { AuthError } from "@/features/auth/server/errors"
import { randomId } from "@/features/auth/server/crypto"

const WINDOW_MS = 1000 * 60 * 15
const MAX_FAILURES = 8

export async function assertAuthAllowed(ip: string) {
  const db = await getAuthDb()
  const since = Date.now() - WINDOW_MS
  await db.execute({
    sql: "DELETE FROM auth_attempts WHERE created_at < ?",
    args: [since],
  })

  const result = await db.execute({
    sql: "SELECT COUNT(*) AS count FROM auth_attempts WHERE ip = ? AND success = 0 AND created_at >= ?",
    args: [ip, since],
  })

  const count = Number(result.rows[0]?.count ?? 0)
  if (count >= MAX_FAILURES) {
    throw new AuthError("Too many sign-in attempts. Try again later.", {
      status: 429,
    })
  }
}

export async function recordAuthAttempt(ip: string, success: boolean) {
  const db = await getAuthDb()
  await db.execute({
    sql: "INSERT INTO auth_attempts (id, ip, created_at, success) VALUES (?, ?, ?, ?)",
    args: [randomId(12), ip, Date.now(), success ? 1 : 0],
  })
}
