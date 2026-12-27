import "server-only"

import { randomId } from "@/features/auth/server/crypto"
import { deviceNameFromUserAgent } from "@/features/auth/server/http"
import type { ShareAccess } from "@/features/shares/lib/types"
import {
  asNullableString,
  asNumber,
  asString,
} from "@/features/shares/server/rows"
import { getDb } from "@/lib/db"

const MAX_LISTED_ACCESSES = 8
const MAX_STORED_USER_AGENT = 200

export async function recordShareAccess(input: {
  shareId: string
  ip: string | null
  userAgent: string | null
}) {
  const db = await getDb()
  const openedAt = Date.now()
  const recent = await db.execute({
    sql: `SELECT id FROM file_share_accesses
          WHERE share_id = ? AND opened_at >= ? AND IFNULL(ip, '') = ?
          LIMIT 1`,
    args: [input.shareId, openedAt - 10_000, input.ip ?? ""],
  })
  if (recent.rows.length > 0) return

  const userAgent = input.userAgent
    ? input.userAgent.slice(0, MAX_STORED_USER_AGENT)
    : null

  await db.batch(
    [
      {
        sql: `INSERT INTO file_share_accesses (id, share_id, opened_at, ip, user_agent)
              VALUES (?, ?, ?, ?, ?)`,
        args: [randomId(12), input.shareId, openedAt, input.ip, userAgent],
      },
      {
        sql: `UPDATE file_shares
              SET last_opened_at = ?, open_count = open_count + 1
              WHERE id = ?`,
        args: [openedAt, input.shareId],
      },
      {
        sql: `UPDATE collection_shares
              SET last_opened_at = ?, open_count = open_count + 1
              WHERE id = ?`,
        args: [openedAt, input.shareId],
      },
    ],
    "write"
  )
}

export async function accessesForShares(shareIds: string[]) {
  const grouped = new Map<string, ShareAccess[]>()
  if (shareIds.length === 0) return grouped

  const db = await getDb()
  const placeholders = shareIds.map(() => "?").join(", ")
  const result = await db.execute({
    sql: `SELECT share_id, opened_at, ip, user_agent
          FROM file_share_accesses
          WHERE share_id IN (${placeholders})
          ORDER BY opened_at DESC`,
    args: shareIds,
  })

  for (const row of result.rows) {
    const record = row as Record<string, unknown>
    const shareId = asString(record.share_id)
    const current = grouped.get(shareId) ?? []
    if (current.length >= MAX_LISTED_ACCESSES) continue
    current.push({
      openedAt: asNumber(record.opened_at),
      ip: asNullableString(record.ip),
      device: deviceNameFromUserAgent(
        asNullableString(record.user_agent),
        "Unknown device"
      ),
    })
    grouped.set(shareId, current)
  }

  return grouped
}
