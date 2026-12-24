import "server-only"

import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto"

export function randomId(bytes = 32) {
  return randomBytes(bytes).toString("base64url")
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex")
}

export function secretsMatch(left: string, right: string) {
  const leftHash = createHash("sha256").update(left).digest()
  const rightHash = createHash("sha256").update(right).digest()
  return timingSafeEqual(leftHash, rightHash)
}

export function hashSecret(value: string) {
  const salt = randomBytes(16)
  const hash = scryptSync(value, salt, 32)
  return `${salt.toString("base64url")}:${hash.toString("base64url")}`
}

export function verifySecret(value: string, stored: string) {
  const [saltValue, hashValue] = stored.split(":")
  if (!saltValue || !hashValue) return false

  const salt = Buffer.from(saltValue, "base64url")
  const expected = Buffer.from(hashValue, "base64url")
  const actual = scryptSync(value, salt, expected.length)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export function createRecoveryCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  const bytes = randomBytes(12)
  const chars = [...bytes].map((byte) => alphabet[byte % alphabet.length])
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`
}

export function normalizeRecoveryCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "")
}
