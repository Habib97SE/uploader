import "server-only"

export type ShareRow = {
  id: string
  file_name: string
  content_type: string
  created_at: number
  expires_at: number | null
  revoked_at: number | null
  pin_hash: string | null
  last_opened_at: number | null
  open_count: number
}

export function asString(value: unknown) {
  return typeof value === "string" ? value : ""
}

export function asNullableString(value: unknown) {
  return typeof value === "string" && value ? value : null
}

export function asNumber(value: unknown) {
  return typeof value === "number" ? value : Number(value) || 0
}

export function asNullableNumber(value: unknown) {
  if (value == null) return null
  const number = typeof value === "number" ? value : Number(value)
  return Number.isFinite(number) ? number : null
}

export function mapShareRow(row: Record<string, unknown>): ShareRow {
  return {
    id: asString(row.id),
    file_name: asString(row.file_name),
    content_type: asString(row.content_type),
    created_at: asNumber(row.created_at),
    expires_at: asNullableNumber(row.expires_at),
    revoked_at: asNullableNumber(row.revoked_at),
    pin_hash: asNullableString(row.pin_hash),
    last_opened_at: asNullableNumber(row.last_opened_at),
    open_count: asNumber(row.open_count),
  }
}

export const SHARE_SELECT = `id, file_name, content_type, created_at, expires_at, revoked_at,
                 pin_hash, last_opened_at, open_count`
