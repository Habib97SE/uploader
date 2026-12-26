import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"

import { cookieOptions, getAuthConfig } from "@/features/auth/server/config"
import { randomId } from "@/features/auth/server/crypto"
import { getAuthDb } from "@/features/auth/server/db"
import { ShareError } from "@/features/shares/server/errors"
import { getDb } from "@/lib/db"

const PIN_WINDOW_MS = 1000 * 60 * 15
const MAX_PIN_FAILURES_PER_IP = 5
const MAX_PIN_FAILURES_PER_SHARE = 12
const UNLOCK_TTL_MS = 1000 * 60 * 60 * 24 * 7

export function shareUnlockCookieName(shareId: string) {
  const { isProduction } = getAuthConfig()
  return isProduction
    ? `__Host-gallery_share_${shareId}`
    : `gallery_share_${shareId}`
}

function unlockExpiry(shareExpiresAt: number | null, now = Date.now()) {
  const ttlExpiry = now + UNLOCK_TTL_MS
  if (shareExpiresAt == null) return ttlExpiry
  return Math.min(ttlExpiry, shareExpiresAt)
}

function signUnlock(shareId: string, pinHash: string, expiresAt: number) {
  const { sessionSecret } = getAuthConfig()
  return createHmac("sha256", sessionSecret)
    .update(`share-unlock:${shareId}:${pinHash}:${expiresAt}`)
    .digest("base64url")
}

export function createShareUnlockCookie(
  shareId: string,
  pinHash: string,
  shareExpiresAt: number | null
) {
  const expiresAt = unlockExpiry(shareExpiresAt)
  const value = `${expiresAt}.${signUnlock(shareId, pinHash, expiresAt)}`
  const maxAge = Math.max(1, Math.floor((expiresAt - Date.now()) / 1000))
  return {
    name: shareUnlockCookieName(shareId),
    value,
    options: cookieOptions(maxAge),
  }
}

export function serializeShareUnlockCookie(
  shareId: string,
  pinHash: string,
  shareExpiresAt: number | null
) {
  const cookie = createShareUnlockCookie(shareId, pinHash, shareExpiresAt)
  const parts = [
    `${cookie.name}=${cookie.value}`,
    `Path=${cookie.options.path}`,
    "HttpOnly",
    `SameSite=${cookie.options.sameSite}`,
    `Max-Age=${cookie.options.maxAge}`,
  ]
  if (cookie.options.secure) parts.push("Secure")
  return parts.join("; ")
}

export function readRequestCookie(request: Request, name: string) {
  const header = request.headers.get("cookie")
  if (!header) return null
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=")
    if (rawName === name) return rest.join("=") || null
  }
  return null
}

export function verifyShareUnlockCookie(
  shareId: string,
  pinHash: string,
  cookieValue: string | undefined | null
) {
  if (!cookieValue) return false
  const separator = cookieValue.indexOf(".")
  if (separator <= 0) return false
  const expiresAt = Number(cookieValue.slice(0, separator))
  const signature = cookieValue.slice(separator + 1)
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt || !signature) {
    return false
  }

  const expected = Buffer.from(signUnlock(shareId, pinHash, expiresAt))
  const actual = Buffer.from(signature)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function assertSharePinAllowed(shareId: string, ip: string) {
  const db = await getDb()
  const since = Date.now() - PIN_WINDOW_MS
  await db.execute({
    sql: "DELETE FROM share_pin_attempts WHERE created_at < ?",
    args: [since],
  })

  const ipFailures = await db.execute({
    sql: `SELECT COUNT(*) AS count FROM share_pin_attempts
          WHERE share_id = ? AND ip = ? AND success = 0 AND created_at >= ?`,
    args: [shareId, ip, since],
  })
  const shareFailures = await db.execute({
    sql: `SELECT COUNT(*) AS count FROM share_pin_attempts
          WHERE share_id = ? AND success = 0 AND created_at >= ?`,
    args: [shareId, since],
  })

  if (
    Number(ipFailures.rows[0]?.count ?? 0) >= MAX_PIN_FAILURES_PER_IP ||
    Number(shareFailures.rows[0]?.count ?? 0) >= MAX_PIN_FAILURES_PER_SHARE
  ) {
    throw new ShareError("Too many PIN attempts. Try again later.", 429)
  }
}

export async function recordSharePinAttempt(
  shareId: string,
  ip: string,
  success: boolean
) {
  const db = await getAuthDb()
  await db.execute({
    sql: "INSERT INTO share_pin_attempts (id, share_id, ip, created_at, success) VALUES (?, ?, ?, ?, ?)",
    args: [randomId(12), shareId, ip, Date.now(), success ? 1 : 0],
  })
}
