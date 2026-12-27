export const SHARE_PIN_MIN_LENGTH = 4
export const SHARE_PIN_MAX_LENGTH = 8

export function normalizeSharePin(value: unknown) {
  if (value == null) return ""
  if (typeof value !== "string" && typeof value !== "number") return ""
  return String(value).trim()
}

export function digitsOnlySharePin(value: string) {
  return value.replace(/\D/g, "").slice(0, SHARE_PIN_MAX_LENGTH)
}

export function isSharePin(value: string) {
  return new RegExp(
    `^\\d{${SHARE_PIN_MIN_LENGTH},${SHARE_PIN_MAX_LENGTH}}$`
  ).test(value)
}

export function requireOptionalSharePin(value: unknown) {
  const pin = normalizeSharePin(value)
  if (!pin) return null
  if (!isSharePin(pin)) {
    throw new Error("PIN must be 4 to 8 digits")
  }
  return pin
}
