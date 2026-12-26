import "server-only"

import { io } from "next/cache"

import { resolveShareExpiry, isShareActive } from "@/features/shares/lib/expiry"
import {
  isShareId,
  isShareToken,
  sharePath,
} from "@/features/shares/lib/tokens"
import type {
  CreatedShare,
  PublicShare,
  ShareSummary,
} from "@/features/shares/lib/types"
import { ShareError } from "@/features/shares/server/errors"
import {
  hashShareToken,
  newShareId,
  newShareToken,
} from "@/features/shares/server/tokens"
import { listB2Files } from "@/features/files/server"
import { isSafeObjectKey } from "@/lib/b2"
import { getDb } from "@/lib/db"

type ShareRow = {
  id: string
  file_name: string
  content_type: string
  created_at: number
  expires_at: number | null
  revoked_at: number | null
}

function asString(value: unknown) {
  return typeof value === "string" ? value : ""
}

function asNumber(value: unknown) {
  return typeof value === "number" ? value : Number(value) || 0
}

function asNullableNumber(value: unknown) {
  if (value == null) return null
  const number = typeof value === "number" ? value : Number(value)
  return Number.isFinite(number) ? number : null
}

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

function toSummary(row: ShareRow): ShareSummary {
  return {
    id: row.id,
    fileName: row.file_name,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }
}

function mapRow(row: Record<string, unknown>): ShareRow {
  return {
    id: asString(row.id),
    file_name: asString(row.file_name),
    content_type: asString(row.content_type),
    created_at: asNumber(row.created_at),
    expires_at: asNullableNumber(row.expires_at),
    revoked_at: asNullableNumber(row.revoked_at),
  }
}

export async function listSharesForFile(
  fileNameValue: unknown
): Promise<ShareSummary[]> {
  await io()
  const fileName = requireFileName(fileNameValue)
  const db = await getDb()
  const result = await db.execute({
    sql: `SELECT id, file_name, content_type, created_at, expires_at, revoked_at
          FROM file_shares
          WHERE file_name = ?
          ORDER BY created_at DESC`,
    args: [fileName],
  })
  const now = Date.now()

  return result.rows
    .map((row) => mapRow(row as Record<string, unknown>))
    .filter((row) => isShareActive(row.expires_at, row.revoked_at, now))
    .map(toSummary)
}

export async function createShare(input: {
  fileName: unknown
  preset: unknown
  expiresAt?: unknown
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

  const files = await listB2Files()
  const file = files.find((item) => item.fileName === fileName)
  if (!file) {
    throw new ShareError("That file is not in the gallery", 404)
  }

  const token = newShareToken()
  const id = newShareId()
  const createdAt = Date.now()
  const db = await getDb()

  await db.execute({
    sql: `INSERT INTO file_shares (
            id, token_hash, file_name, file_id, content_type, created_at, expires_at, revoked_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
    args: [
      id,
      hashShareToken(token),
      fileName,
      file.fileId,
      file.contentType,
      createdAt,
      expiresAt,
    ],
  })

  return {
    id,
    fileName,
    createdAt,
    expiresAt,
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
  if (existing.rows.length === 0) {
    throw new ShareError("Share link not found", 404)
  }

  await db.execute({
    sql: "UPDATE file_shares SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL",
    args: [Date.now(), id],
  })
}

export async function resolvePublicShare(
  token: string
): Promise<(PublicShare & { fileName: string }) | null> {
  await io()
  if (!isShareToken(token)) return null

  const db = await getDb()
  const result = await db.execute({
    sql: `SELECT id, file_name, content_type, created_at, expires_at, revoked_at
          FROM file_shares
          WHERE token_hash = ?`,
    args: [hashShareToken(token)],
  })
  const row = result.rows[0]
  if (!row) return null

  const share = mapRow(row as Record<string, unknown>)
  if (!isShareActive(share.expires_at, share.revoked_at)) return null
  if (!isSafeObjectKey(share.file_name)) return null

  return {
    fileName: share.file_name,
    contentType: share.content_type,
    expiresAt: share.expires_at,
  }
}
