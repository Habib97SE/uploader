import "server-only"

import { io } from "next/cache"

import { hashSecret } from "@/features/auth/server/crypto"
import { resolveShareExpiry, isShareActive } from "@/features/shares/lib/expiry"
import { requireOptionalSharePin } from "@/features/shares/lib/pin"
import { isShareId, sharePath } from "@/features/shares/lib/tokens"
import type { CreatedShare, ShareSummary } from "@/features/shares/lib/types"
import { accessesForShares } from "@/features/shares/server/access"
import { ShareError } from "@/features/shares/server/errors"
import {
  mapShareRow,
  SHARE_SELECT,
  type ShareRow,
} from "@/features/shares/server/rows"
import {
  hashShareToken,
  newShareId,
  newShareToken,
} from "@/features/shares/server/tokens"
import { listFiles } from "@/features/files/server"
import { isSafeObjectKey } from "@/lib/storage"
import { getDb } from "@/lib/db"

function requireFileName(value: unknown) {
  if (typeof value !== "string" || !isSafeObjectKey(value)) {
    throw new ShareError("Missing file name")
  }
  return value
}

function requireShareId(value: string) {
  if (!isShareId(value)) {
    throw new ShareError("Share link not found", 404)
  }
  return value
}

function toSummary(
  row: ShareRow,
  accesses: ShareSummary["accesses"] = []
): ShareSummary {
  return {
    id: row.id,
    fileName: row.file_name,
    collectionId: null,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    pinRequired: Boolean(row.pin_hash),
    lastOpenedAt: row.last_opened_at,
    openCount: row.open_count,
    accesses,
  }
}

export async function listSharesForFile(
  fileNameValue: unknown
): Promise<ShareSummary[]> {
  await io()
  const fileName = requireFileName(fileNameValue)
  const db = await getDb()
  const result = await db.execute({
    sql: `SELECT ${SHARE_SELECT}
          FROM file_shares
          WHERE file_name = ?
          ORDER BY created_at DESC`,
    args: [fileName],
  })
  const now = Date.now()
  const rows = result.rows
    .map((row) => mapShareRow(row as Record<string, unknown>))
    .filter((row) => isShareActive(row.expires_at, row.revoked_at, now))
  const accesses = await accessesForShares(rows.map((row) => row.id))

  return rows.map((row) => toSummary(row, accesses.get(row.id) ?? []))
}

export async function createShare(input: {
  fileName: unknown
  preset: unknown
  expiresAt?: unknown
  pin?: unknown
}): Promise<CreatedShare> {
  await io()
  const fileName = requireFileName(input.fileName)

  let expiresAt: number | null
  try {
    expiresAt = resolveShareExpiry(input.preset, input.expiresAt)
  } catch (error) {
    throw new ShareError(
      error instanceof Error ? error.message : "Choose when this link should expire"
    )
  }

  let pin: string | null
  try {
    pin = requireOptionalSharePin(input.pin)
  } catch (error) {
    throw new ShareError(
      error instanceof Error ? error.message : "PIN must be 4 to 8 digits"
    )
  }

  const files = await listFiles()
  const file = files.find((item) => item.fileName === fileName)
  if (!file) {
    throw new ShareError("That file is not in the gallery", 404)
  }

  const token = newShareToken()
  const id = newShareId()
  const createdAt = Date.now()
  const db = await getDb()

  const inserted = await db.execute({
    sql: `INSERT INTO file_shares (
            id, token_hash, file_name, file_id, content_type, created_at, expires_at, revoked_at,
            pin_hash, last_opened_at, open_count
          ) SELECT ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, 0
            WHERE NOT EXISTS (SELECT 1 FROM trash_files WHERE file_name = ?)`,
    args: [
      id,
      hashShareToken(token),
      fileName,
      file.fileId,
      file.contentType,
      createdAt,
      expiresAt,
      pin ? hashSecret(pin) : null,
      fileName,
    ],
  })

  if (inserted.rowsAffected === 0) {
    throw new ShareError("That file is not in the gallery", 404)
  }

  return {
    id,
    fileName,
    collectionId: null,
    createdAt,
    expiresAt,
    pinRequired: Boolean(pin),
    lastOpenedAt: null,
    openCount: 0,
    accesses: [],
    path: sharePath(token),
  }
}

export async function revokeShare(idValue: string) {
  await io()
  const id = requireShareId(idValue)
  const db = await getDb()
  const existing = await db.execute({
    sql: "SELECT id, revoked_at FROM file_shares WHERE id = ?",
    args: [id],
  })
  if (existing.rows.length > 0) {
    await db.execute({
      sql: "UPDATE file_shares SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL",
      args: [Date.now(), id],
    })
    return
  }

  const collectionShare = await db.execute({
    sql: "SELECT id, revoked_at FROM collection_shares WHERE id = ?",
    args: [id],
  })
  if (collectionShare.rows.length === 0) {
    throw new ShareError("Share link not found", 404)
  }

  await db.execute({
    sql: "UPDATE collection_shares SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL",
    args: [Date.now(), id],
  })
}
