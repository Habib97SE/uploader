import "server-only"

import { requireApiSession } from "@/features/auth/server/dal"
import {
  assertSameOrigin,
  authErrorResponse,
  jsonError,
} from "@/features/auth/server/http"
import { AuthError } from "@/features/auth/server/errors"
import { downloadB2Object } from "@/features/files/server"
import {
  createShare,
  listSharesForFile,
  resolvePublicShare,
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
    const fileName = new URL(request.url).searchParams.get("fileName")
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
    const share = await createShare({
      fileName: body?.fileName,
      preset: body?.preset,
      expiresAt: body?.expiresAt,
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

export async function handleShareMedia(token: string) {
  try {
    const share = await resolvePublicShare(token)
    if (!share) return unavailableShare()

    const response = await downloadB2Object(share.fileName)
    if (!response.ok || !response.body) {
      return Response.json(
        { error: "Could not open that file" },
        { status: response.status === 404 ? 404 : 502 }
      )
    }

    const contentType = response.headers.get("content-type") || share.contentType
    const inline = isInlineSafeType(contentType)

    return new Response(response.body, {
      headers: {
        "Content-Type": inline ? contentType : "application/octet-stream",
        "Cache-Control": "private, no-store",
        "Content-Disposition": inline ? "inline" : "attachment",
      },
    })
  } catch (error) {
    console.error("Could not open that shared file", error)
    return Response.json({ error: "Could not open that file" }, { status: 500 })
  }
}
