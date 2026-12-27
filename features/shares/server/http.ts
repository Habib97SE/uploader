import "server-only"

import { requireApiSession } from "@/features/auth/server/dal"
import {
  assertSameOrigin,
  authErrorResponse,
  getRequestIp,
  jsonError,
} from "@/features/auth/server/http"
import { AuthError } from "@/features/auth/server/errors"
import { requestedByteRange } from "@/features/files/lib/range"
import { streamedFileResponse } from "@/features/files/server/stream-file"
import { downloadObject } from "@/features/files/server"
import { streamThumb } from "@/features/files/server/thumb"
import {
  createCollectionShare,
  listSharesForCollection,
} from "@/features/shares/server/collection-shares"
import {
  authorizeShareMedia,
  unlockPublicShare,
} from "@/features/shares/server/public"
import {
  createShare,
  listSharesForFile,
  revokeShare,
} from "@/features/shares/server/shares"
import { ShareError } from "@/features/shares/server/errors"
import { isInlineSafeType } from "@/lib/media"

function shareErrorResponse(error: unknown, fallback: string) {
  if (error instanceof ShareError) {
    return jsonError(error.message, error.status)
  }
  if (error instanceof AuthError && error.message === "Invalid origin") {
    return jsonError("Invalid origin", 403)
  }
  return authErrorResponse(error, fallback)
}

async function readJson(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown> | null
  } catch {
    throw new ShareError("Invalid JSON")
  }
}

export async function handleListShares(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  try {
    const params = new URL(request.url).searchParams
    const collectionId = params.get("collectionId")
    if (collectionId) {
      return Response.json({
        shares: await listSharesForCollection(collectionId),
      })
    }
    const fileName = params.get("fileName")
    return Response.json({ shares: await listSharesForFile(fileName) })
  } catch (error) {
    return shareErrorResponse(error, "Could not load share links")
  }
}

export async function handleCreateShare(request: Request) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    const body = await readJson(request)
    const share =
      body?.collectionId != null
        ? await createCollectionShare({
            collectionId: body.collectionId,
            preset: body?.preset,
            expiresAt: body?.expiresAt,
            pin: body?.pin,
          })
        : await createShare({
            fileName: body?.fileName,
            preset: body?.preset,
            expiresAt: body?.expiresAt,
            pin: body?.pin,
          })
    return Response.json({ share }, { status: 201 })
  } catch (error) {
    return shareErrorResponse(error, "Could not create that share link")
  }
}

export async function handleRevokeShare(request: Request, id: string) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized

    await revokeShare(id)
    return Response.json({ ok: true })
  } catch (error) {
    return shareErrorResponse(error, "Could not turn off that share link")
  }
}

function unavailableShare() {
  return Response.json(
    { error: "This share link is no longer available" },
    { status: 404 }
  )
}

function lockedShare() {
  return Response.json({ error: "PIN required" }, { status: 401 })
}

export async function handleUnlockShare(token: string, request: Request) {
  try {
    assertSameOrigin(request)
    const body = await readJson(request)
    const unlocked = await unlockPublicShare({
      token,
      pin: body?.pin,
      challenge: body?.challenge,
      website: body?.website,
      ip: getRequestIp(request),
      userAgent: request.headers.get("user-agent"),
    })
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": unlocked.cookie,
      },
    })
  } catch (error) {
    return shareErrorResponse(error, "Could not unlock that share link")
  }
}

export async function handleShareMedia(
  token: string,
  request: Request,
  options: { head?: boolean } = {}
) {
  try {
    const access = await authorizeShareMedia(token, request)
    if (access.status === "unavailable") return unavailableShare()
    if (access.status === "locked") return lockedShare()

    const share = access.share
    const range = options.head
      ? "bytes=0-0"
      : requestedByteRange(request.headers.get("range"))
    const response = await downloadObject(share.fileName, range)
    const contentType =
      response.headers.get("content-type") || share.contentType || ""
    const inline = isInlineSafeType(contentType)

    return streamedFileResponse(response, {
      contentType: inline ? contentType : "application/octet-stream",
      disposition: inline ? "inline" : "attachment",
      head: options.head,
      ranges: true,
      range,
    })
  } catch (error) {
    console.error("Could not open that shared file", error)
    return Response.json({ error: "Could not open that file" }, { status: 500 })
  }
}

export async function handleShareThumb(token: string, request: Request) {
  try {
    const access = await authorizeShareMedia(token, request)
    if (access.status === "unavailable") return unavailableShare()
    if (access.status === "locked") return lockedShare()

    return streamThumb(request, access.share.fileName, "private, no-store")
  } catch (error) {
    console.error("Could not open that shared thumbnail", error)
    return Response.json(
      { error: "Could not make a thumbnail" },
      { status: 500 }
    )
  }
}
