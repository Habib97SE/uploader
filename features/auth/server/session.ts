import "server-only"

import { io } from "next/cache"
import { cookies } from "next/headers"

import { isE2eAuthBypassEnabled } from "@/features/auth/e2e-bypass"
import { cookieOptions, getAuthConfig } from "@/features/auth/server/config"
import { randomId, sha256 } from "@/features/auth/server/crypto"
import { getAuthDb } from "@/features/auth/server/db"
import { AuthError, REAUTH_REQUIRED } from "@/features/auth/server/errors"

export type AuthSession = {
  idHash: string
  createdAt: number
  expiresAt: number
}

function hashSessionId(sessionId: string) {
  const { sessionSecret } = getAuthConfig()
  return sha256(`${sessionSecret}:${sessionId}`)
}

export async function createSession(userAgent: string | null) {
  const config = getAuthConfig()
  const db = await getAuthDb()
  const sessionId = randomId(32)
  const now = Date.now()
  const expiresAt = now + config.absoluteTimeoutMs
  const cookieStore = await cookies()

  // Signing in again replaces this browser's session instead of adding one.
  const previousId = cookieStore.get(config.sessionCookie)?.value
  if (previousId) {
    await db.execute({
      sql: "DELETE FROM sessions WHERE id_hash = ?",
      args: [hashSessionId(previousId)],
    })
  }

  await db.execute({
    sql: "INSERT INTO sessions (id_hash, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?)",
    args: [hashSessionId(sessionId), now, expiresAt, now, userAgent],
  })

  cookieStore.set(
    config.sessionCookie,
    sessionId,
    cookieOptions(Math.floor(config.absoluteTimeoutMs / 1000))
  )
}

export async function getSession(): Promise<AuthSession | null> {
  await io()

  if (isE2eAuthBypassEnabled()) {
    await cookies()
    return {
      idHash: "e2e-bypass",
      createdAt: Date.now(),
      expiresAt: Number.MAX_SAFE_INTEGER,
    }
  }

  const cookieStore = await cookies()
  const config = getAuthConfig()
  const sessionId = cookieStore.get(config.sessionCookie)?.value
  if (!sessionId) return null

  const db = await getAuthDb()
  const idHash = hashSessionId(sessionId)
  const result = await db.execute({
    sql: "SELECT id_hash, created_at, expires_at, last_seen_at FROM sessions WHERE id_hash = ?",
    args: [idHash],
  })

  const row = result.rows[0]
  if (!row) return null

  const now = Date.now()
  const createdAt = Number(row.created_at)
  const expiresAt = Number(row.expires_at)
  const lastSeenAt = Number(row.last_seen_at)

  if (
    now > expiresAt ||
    now - lastSeenAt > config.idleTimeoutMs ||
    now - createdAt > config.absoluteTimeoutMs
  ) {
    await db.execute({
      sql: "DELETE FROM sessions WHERE id_hash = ?",
      args: [idHash],
    })
    return null
  }

  if (now - lastSeenAt > 1000 * 60 * 5) {
    await db.execute({
      sql: "UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?",
      args: [now, idHash],
    })
  }

  return { idHash, createdAt, expiresAt }
}

/**
 * Gate for actions that change who can sign in. A long-lived session is not
 * enough: the owner must have signed in within the last few minutes.
 */
export async function requireRecentSignIn() {
  const session = await getSession()
  if (!session) {
    throw new AuthError("Sign in required", { status: 401 })
  }
  if (Date.now() - session.createdAt > getAuthConfig().recentSignInMs) {
    throw new AuthError("Confirm it is you with a passkey, then try again.", {
      status: 403,
      code: REAUTH_REQUIRED,
    })
  }
  return session
}

export async function clearSessionCookie() {
  const config = getAuthConfig()
  const cookieStore = await cookies()
  cookieStore.set(config.sessionCookie, "", cookieOptions(0))
}

export async function destroyCurrentSession() {
  const config = getAuthConfig()
  const cookieStore = await cookies()
  const sessionId = cookieStore.get(config.sessionCookie)?.value
  if (sessionId) {
    const db = await getAuthDb()
    await db.execute({
      sql: "DELETE FROM sessions WHERE id_hash = ?",
      args: [hashSessionId(sessionId)],
    })
  }
  await clearSessionCookie()
}

export async function destroyOtherSessions(currentIdHash: string) {
  const db = await getAuthDb()
  await db.execute({
    sql: "DELETE FROM sessions WHERE id_hash <> ?",
    args: [currentIdHash],
  })
}

export async function destroyAllSessions() {
  const db = await getAuthDb()
  await db.execute("DELETE FROM sessions")
  await clearSessionCookie()
}

export async function countPasskeys() {
  const db = await getAuthDb()
  const result = await db.execute("SELECT COUNT(*) AS count FROM passkeys")
  return Number(result.rows[0]?.count ?? 0)
}
