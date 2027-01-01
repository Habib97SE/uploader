import "server-only"

import { io } from "next/cache"
import { cookies, headers } from "next/headers"

import { verifySecret } from "@/features/auth/server/crypto"
import { getRequestIp } from "@/features/auth/server/http"
import { getCollectionRow } from "@/features/collections/server/rows"
import { CollectionError } from "@/features/collections/server/errors"
import { isShareActive } from "@/features/shares/lib/expiry"
import { requireOptionalSharePin } from "@/features/shares/lib/pin"
import { isShareToken } from "@/features/shares/lib/tokens"
import type {
  PublicCollectionShare,
  PublicShare,
  PublicShareView,
} from "@/features/shares/lib/types"
import { recordShareAccess } from "@/features/shares/server/access"
import {
  assertShareUnlockHuman,
  createShareUnlockChallenge,
} from "@/features/shares/server/bot"
import {
  currentCollectionShareFiles,
  COLLECTION_SHARE_SELECT,
  mapCollectionShareRow,
  toPublicShareFiles,
  type CollectionShareRow,
} from "@/features/shares/server/collection-shares"
import { ShareError } from "@/features/shares/server/errors"
import { mapShareRow, SHARE_SELECT, type ShareRow } from "@/features/shares/server/rows"
import { hashShareToken } from "@/features/shares/server/tokens"
import {
  assertSharePinAllowed,
  readRequestCookie,
  recordSharePinAttempt,
  serializeShareUnlockCookie,
  shareUnlockCookieName,
  verifyShareUnlockCookie,
} from "@/features/shares/server/unlock"
import { isSafeObjectKey } from "@/lib/storage"
import { getDb } from "@/lib/db"
import { isTrashed } from "@/features/trash/server/records"

type ActiveFileShare = ShareRow & { kind: "file" }
type ActiveCollectionShare = CollectionShareRow & {
  kind: "collection"
  name: string
}
type ActiveShare = ActiveFileShare | ActiveCollectionShare

function toPublicShare(row: ShareRow): PublicShare & { fileName: string } {
  return {
    kind: "file",
    fileName: row.file_name,
    contentType: row.content_type,
    expiresAt: row.expires_at,
  }
}

async function findActiveShareByToken(token: string): Promise<ActiveShare | null> {
  if (!isShareToken(token)) return null

  const db = await getDb()
  const fileResult = await db.execute({
    sql: `SELECT ${SHARE_SELECT}
          FROM file_shares
          WHERE token_hash = ?`,
    args: [hashShareToken(token)],
  })
  const fileRow = fileResult.rows[0]
  if (fileRow) {
    const share = mapShareRow(fileRow as Record<string, unknown>)
    if (!isShareActive(share.expires_at, share.revoked_at)) return null
    if (!isSafeObjectKey(share.file_name)) return null
    if (await isTrashed(share.file_name)) return null
    return { kind: "file", ...share }
  }

  const collectionResult = await db.execute({
    sql: `SELECT ${COLLECTION_SHARE_SELECT}
          FROM collection_shares
          WHERE token_hash = ?`,
    args: [hashShareToken(token)],
  })
  const collectionRow = collectionResult.rows[0]
  if (!collectionRow) return null

  const share = mapCollectionShareRow(collectionRow as Record<string, unknown>)
  if (!isShareActive(share.expires_at, share.revoked_at)) return null

  try {
    const collection = await getCollectionRow(share.collection_id)
    return { kind: "collection", name: collection.name, ...share }
  } catch (error) {
    if (error instanceof CollectionError && error.status === 404) return null
    throw error
  }
}

function shareIsUnlocked(
  share: { id: string; pin_hash: string | null },
  cookieValue: string | null
) {
  if (!share.pin_hash) return true
  return verifyShareUnlockCookie(share.id, share.pin_hash, cookieValue)
}

async function toOpenCollectionShare(
  share: ActiveCollectionShare
): Promise<PublicCollectionShare> {
  const files = await currentCollectionShareFiles(share.collection_id)
  return {
    kind: "collection",
    collectionId: share.collection_id,
    name: share.name,
    files: toPublicShareFiles(files),
    expiresAt: share.expires_at,
  }
}

export async function resolvePublicShare(
  token: string,
  cookieValue?: string | null
): Promise<(PublicShare & { fileName: string }) | null> {
  await io()
  const share = await findActiveShareByToken(token)
  if (!share || share.kind !== "file") return null
  if (!shareIsUnlocked(share, cookieValue ?? null)) return null
  return toPublicShare(share)
}

export async function loadPublicShareView(
  token: string,
  cookieValue?: string | null
): Promise<PublicShareView & { shareId?: string }> {
  await io()
  const share = await findActiveShareByToken(token)
  if (!share) return { status: "unavailable" }
  if (!shareIsUnlocked(share, cookieValue ?? null)) {
    return {
      status: "locked",
      shareId: share.id,
      challenge: createShareUnlockChallenge(share.id),
    }
  }
  if (share.kind === "collection") {
    return {
      status: "open",
      shareId: share.id,
      ...(await toOpenCollectionShare(share)),
    }
  }
  return { status: "open", shareId: share.id, ...toPublicShare(share) }
}

export async function loadPublicShareViewFromRequest(token: string) {
  await io()
  const share = await findActiveShareByToken(token)
  if (!share) return { status: "unavailable" as const }

  const cookieStore = await cookies()
  const cookieValue = cookieStore.get(shareUnlockCookieName(share.id))?.value
  if (!shareIsUnlocked(share, cookieValue ?? null)) {
    return {
      status: "locked" as const,
      shareId: share.id,
      challenge: createShareUnlockChallenge(share.id),
    }
  }

  const headerStore = await headers()
  await recordShareAccess({
    shareId: share.id,
    ip: getRequestIp(new Request("http://share.local", { headers: headerStore })),
    userAgent: headerStore.get("user-agent"),
  })

  if (share.kind === "collection") {
    return {
      status: "open" as const,
      shareId: share.id,
      ...(await toOpenCollectionShare(share)),
    }
  }

  return {
    status: "open" as const,
    shareId: share.id,
    ...toPublicShare(share),
  }
}

export async function unlockPublicShare(input: {
  token: string
  pin: unknown
  challenge: unknown
  website: unknown
  ip: string
  userAgent: string | null
}) {
  await io()
  const share = await findActiveShareByToken(input.token)
  if (!share) {
    throw new ShareError("This share link is no longer available", 404)
  }
  if (!share.pin_hash) {
    throw new ShareError("This link does not need a PIN")
  }

  await assertSharePinAllowed(share.id, input.ip)

  let pin = ""
  let matches = false
  let error: ShareError | null = null

  try {
    assertShareUnlockHuman({
      shareId: share.id,
      challenge: input.challenge,
      website: input.website,
    })
    try {
      pin = requireOptionalSharePin(input.pin) ?? ""
    } catch {
      pin = ""
    }
    if (!pin) {
      error = new ShareError("Enter the PIN for this link")
    } else {
      matches = verifySecret(pin, share.pin_hash)
      if (!matches) {
        error = new ShareError("That PIN is not correct")
      }
    }
  } catch (caught) {
    error =
      caught instanceof ShareError
        ? caught
        : new ShareError("Could not verify that request")
  }

  await recordSharePinAttempt(share.id, input.ip, matches)
  if (error) throw error

  return {
    cookie: serializeShareUnlockCookie(
      share.id,
      share.pin_hash,
      share.expires_at
    ),
  }
}

function requestedShareFileName(request: Request) {
  const fileName = new URL(request.url).searchParams.get("fileName")
  if (!fileName) return null
  if (!isSafeObjectKey(fileName)) return null
  return fileName
}

export async function authorizeShareMedia(token: string, request: Request) {
  await io()
  const share = await findActiveShareByToken(token)
  if (!share) return { status: "unavailable" as const }
  const cookieValue = readRequestCookie(
    request,
    shareUnlockCookieName(share.id)
  )
  if (!shareIsUnlocked(share, cookieValue)) {
    return { status: "locked" as const }
  }

  const requestedName = requestedShareFileName(request)

  if (share.kind === "file") {
    if (requestedName && requestedName !== share.file_name) {
      return { status: "unavailable" as const }
    }
    return { status: "open" as const, share: toPublicShare(share) }
  }

  if (!requestedName) return { status: "unavailable" as const }
  const files = await currentCollectionShareFiles(share.collection_id)
  const file = files.find((item) => item.fileName === requestedName)
  if (!file) return { status: "unavailable" as const }

  return {
    status: "open" as const,
    share: {
      kind: "file" as const,
      fileName: file.fileName,
      contentType: file.contentType,
      expiresAt: share.expires_at,
    },
  }
}
