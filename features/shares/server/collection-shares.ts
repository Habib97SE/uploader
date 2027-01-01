import "server-only"

import { io } from "next/cache"

import { hashSecret } from "@/features/auth/server/crypto"
import { isCollectionId } from "@/features/collections/lib/names"
import { getCollectionRow, listItemRows } from "@/features/collections/server/rows"
import { CollectionError } from "@/features/collections/server/errors"
import { resolveShareExpiry, isShareActive } from "@/features/shares/lib/expiry"
import { requireOptionalSharePin } from "@/features/shares/lib/pin"
import { sharePath } from "@/features/shares/lib/tokens"
import type { CreatedShare, PublicShareFile, ShareSummary } from "@/features/shares/lib/types"
import { accessesForShares } from "@/features/shares/server/access"
import { ShareError } from "@/features/shares/server/errors"
import {
  asNullableNumber,
  asNullableString,
  asNumber,
  asString,
} from "@/features/shares/server/rows"
import {
  hashShareToken,
  newShareId,
  newShareToken,
} from "@/features/shares/server/tokens"
import { listObjects } from "@/features/files/server"
import type { StoredFile } from "@/features/files/lib/types"
import { getDb } from "@/lib/db"
import { excludeTrashed } from "@/features/trash/server/records"

export type CollectionShareRow = {
  id: string
  collection_id: string
  created_at: number
  expires_at: number | null
  revoked_at: number | null
  pin_hash: string | null
  last_opened_at: number | null
  open_count: number
}

export const COLLECTION_SHARE_SELECT = `id, collection_id, created_at, expires_at, revoked_at,
                 pin_hash, last_opened_at, open_count`

export function mapCollectionShareRow(
  row: Record<string, unknown>
): CollectionShareRow {
  return {
    id: asString(row.id),
    collection_id: asString(row.collection_id),
    created_at: asNumber(row.created_at),
    expires_at: asNullableNumber(row.expires_at),
    revoked_at: asNullableNumber(row.revoked_at),
    pin_hash: asNullableString(row.pin_hash),
    last_opened_at: asNullableNumber(row.last_opened_at),
    open_count: asNumber(row.open_count),
  }
}

function requireCollectionId(value: unknown) {
  if (typeof value !== "string" || !isCollectionId(value)) {
    throw new ShareError("Collection not found", 404)
  }
  return value
}

function toSummary(
  row: CollectionShareRow,
  accesses: ShareSummary["accesses"] = []
): ShareSummary {
  return {
    id: row.id,
    fileName: null,
    collectionId: row.collection_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    pinRequired: Boolean(row.pin_hash),
    lastOpenedAt: row.last_opened_at,
    openCount: row.open_count,
    accesses,
  }
}

async function requireExistingCollection(collectionId: string) {
  try {
    return await getCollectionRow(collectionId)
  } catch (error) {
    if (error instanceof CollectionError && error.status === 404) {
      throw new ShareError("Collection not found", 404)
    }
    throw error
  }
}

export async function currentCollectionShareFiles(
  collectionId: string,
  catalogFiles?: StoredFile[]
): Promise<StoredFile[]> {
  const files = await excludeTrashed(catalogFiles ?? (await listObjects()))
  const catalog = new Map(files.map((file) => [file.fileName, file]))
  const items = await listItemRows(collectionId)
  return items
    .map((item) => catalog.get(item.file_name))
    .filter((file): file is StoredFile => Boolean(file))
}

export function toPublicShareFiles(files: StoredFile[]): PublicShareFile[] {
  return files.map((file) => ({
    fileName: file.fileName,
    contentType: file.contentType,
  }))
}

export async function listSharesForCollection(
  collectionIdValue: unknown
): Promise<ShareSummary[]> {
  await io()
  const collectionId = requireCollectionId(collectionIdValue)
  await requireExistingCollection(collectionId)
  const db = await getDb()
  const result = await db.execute({
    sql: `SELECT ${COLLECTION_SHARE_SELECT}
          FROM collection_shares
          WHERE collection_id = ?
          ORDER BY created_at DESC`,
    args: [collectionId],
  })
  const now = Date.now()
  const rows = result.rows
    .map((row) => mapCollectionShareRow(row as Record<string, unknown>))
    .filter((row) => isShareActive(row.expires_at, row.revoked_at, now))
  const accesses = await accessesForShares(rows.map((row) => row.id))

  return rows.map((row) => toSummary(row, accesses.get(row.id) ?? []))
}

export async function createCollectionShare(input: {
  collectionId: unknown
  preset: unknown
  expiresAt?: unknown
  pin?: unknown
}): Promise<CreatedShare> {
  await io()
  const collectionId = requireCollectionId(input.collectionId)
  await requireExistingCollection(collectionId)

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

  const token = newShareToken()
  const id = newShareId()
  const createdAt = Date.now()
  const db = await getDb()

  await db.execute({
    sql: `INSERT INTO collection_shares (
            id, token_hash, collection_id, created_at, expires_at, revoked_at,
            pin_hash, last_opened_at, open_count
          ) VALUES (?, ?, ?, ?, ?, NULL, ?, NULL, 0)`,
    args: [
      id,
      hashShareToken(token),
      collectionId,
      createdAt,
      expiresAt,
      pin ? hashSecret(pin) : null,
    ],
  })

  return {
    id,
    fileName: null,
    collectionId,
    createdAt,
    expiresAt,
    pinRequired: Boolean(pin),
    lastOpenedAt: null,
    openCount: 0,
    accesses: [],
    path: sharePath(token),
  }
}
