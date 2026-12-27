export const SHARE_PIN_MIN_WAIT_MS = 400
export const SHARE_PIN_CHALLENGE_TTL_MS = 1000 * 60 * 30

export function challengeIssuedAt(challenge: string) {
  const issuedAt = Number(challenge.split(".")[0])
  return Number.isFinite(issuedAt) ? issuedAt : 0
}
