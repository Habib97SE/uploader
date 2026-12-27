import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"

import { getAuthConfig } from "@/features/auth/server/config"
import { randomId } from "@/features/auth/server/crypto"
import {
  SHARE_PIN_CHALLENGE_TTL_MS,
  SHARE_PIN_MIN_WAIT_MS,
  challengeIssuedAt,
} from "@/features/shares/lib/challenge"
import { ShareError } from "@/features/shares/server/errors"

function signChallenge(shareId: string, issuedAt: number, nonce: string) {
  const { sessionSecret } = getAuthConfig()
  return createHmac("sha256", sessionSecret)
    .update(`share-pin-challenge:${shareId}:${issuedAt}:${nonce}`)
    .digest("base64url")
}

export function createShareUnlockChallenge(shareId: string, now = Date.now()) {
  const nonce = randomId(12)
  return `${now}.${nonce}.${signChallenge(shareId, now, nonce)}`
}

export function assertShareUnlockHuman(input: {
  shareId: string
  challenge: unknown
  website: unknown
  now?: number
}) {
  if (typeof input.website === "string" && input.website.trim()) {
    throw new ShareError("Could not verify that request")
  }

  if (typeof input.challenge !== "string" || !input.challenge) {
    throw new ShareError("Could not verify that request")
  }

  const parts = input.challenge.split(".")
  const [issuedRaw, nonce, signature] = parts
  const issuedAt = challengeIssuedAt(input.challenge)
  if (parts.length !== 3 || !issuedRaw || !nonce || !signature || !issuedAt) {
    throw new ShareError("Could not verify that request")
  }

  const now = input.now ?? Date.now()
  const age = now - issuedAt
  if (age < SHARE_PIN_MIN_WAIT_MS || age > SHARE_PIN_CHALLENGE_TTL_MS) {
    throw new ShareError("Could not verify that request")
  }

  const expected = Buffer.from(signChallenge(input.shareId, issuedAt, nonce))
  const actual = Buffer.from(signature)
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new ShareError("Could not verify that request")
  }
}
