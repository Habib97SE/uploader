export const SHARE_PRESETS = [
  "1d",
  "7d",
  "30d",
  "1y",
  "never",
  "custom",
] as const

export type SharePreset = (typeof SHARE_PRESETS)[number]

export const SHARE_CUSTOM_MAX_MS = 1000 * 60 * 60 * 24 * 365 * 10

const DAY_MS = 1000 * 60 * 60 * 24

export function isSharePreset(value: unknown): value is SharePreset {
  return (
    typeof value === "string" &&
    (SHARE_PRESETS as readonly string[]).includes(value)
  )
}

export function expiresAtFromPreset(
  preset: Exclude<SharePreset, "custom">,
  now = Date.now()
): number | null {
  if (preset === "never") return null
  if (preset === "1d") return now + DAY_MS
  if (preset === "7d") return now + 7 * DAY_MS
  if (preset === "30d") return now + 30 * DAY_MS

  const date = new Date(now)
  date.setFullYear(date.getFullYear() + 1)
  return date.getTime()
}

export function resolveShareExpiry(
  presetValue: unknown,
  expiresAtValue: unknown,
  now = Date.now()
): number | null {
  if (!isSharePreset(presetValue)) {
    throw new Error("Choose when this link should expire")
  }

  if (presetValue !== "custom") {
    return expiresAtFromPreset(presetValue, now)
  }

  const expiresAt =
    typeof expiresAtValue === "number"
      ? expiresAtValue
      : typeof expiresAtValue === "string"
        ? Date.parse(expiresAtValue)
        : Number.NaN

  if (!Number.isFinite(expiresAt)) {
    throw new Error("Enter a custom expiry date and time")
  }
  if (expiresAt <= now) {
    throw new Error("Custom expiry must be in the future")
  }
  if (expiresAt > now + SHARE_CUSTOM_MAX_MS) {
    throw new Error("Custom expiry must be within 10 years")
  }

  return expiresAt
}

export function isShareActive(
  expiresAt: number | null,
  revokedAt: number | null,
  now = Date.now()
) {
  if (revokedAt != null) return false
  if (expiresAt != null && expiresAt <= now) return false
  return true
}
