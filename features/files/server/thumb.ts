import "server-only"

import { createHash } from "node:crypto"

import sharp from "sharp"

import { requireApiSession } from "@/features/auth/server/dal"
import { downloadObject, isSafeObjectKey } from "@/features/files/server"
import { isImageMedia } from "@/lib/media"
import { isTrashed } from "@/features/trash/server/records"

export const THUMB_MAX_EDGE = 480
export const THUMB_CACHE_CONTROL = "private, max-age=86400"
const MAX_SOURCE_BYTES = 50 * 1024 * 1024
const MAX_CACHE_ENTRIES = 200

type CachedThumb = {
  bytes: Buffer
  etag: string
}

type ThumbError = Error & { status: number }

const cache = new Map<string, CachedThumb>()
const inflight = new Map<string, Promise<CachedThumb>>()

export function clearThumbCache() {
  cache.clear()
  inflight.clear()
}

function thumbError(message: string, status: number): ThumbError {
  return Object.assign(new Error(message), { status })
}

function remember(fileName: string, thumb: CachedThumb) {
  if (cache.has(fileName)) cache.delete(fileName)
  cache.set(fileName, thumb)
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}

async function drain(response: Response) {
  if (!response.body) return
  await response.arrayBuffer()
}

export async function makeJpegThumb(source: Buffer) {
  return sharp(source, { failOn: "none" })
    .rotate()
    .resize({
      width: THUMB_MAX_EDGE,
      height: THUMB_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer()
}

function thumbResponse(
  thumb: CachedThumb,
  request: Request,
  cacheControl = THUMB_CACHE_CONTROL
) {
  const headers = {
    ETag: thumb.etag,
    "Cache-Control": cacheControl,
    Vary: "Cookie",
  }

  if (request.headers.get("if-none-match") === thumb.etag) {
    return new Response(null, { status: 304, headers })
  }

  return new Response(new Uint8Array(thumb.bytes), {
    status: 200,
    headers: {
      ...headers,
      "Content-Type": "image/jpeg",
      "Content-Disposition": "inline",
      "Content-Length": String(thumb.bytes.byteLength),
    },
  })
}

async function loadThumb(fileName: string) {
  const cached = cache.get(fileName)
  if (cached) {
    remember(fileName, cached)
    return cached
  }

  const pending = inflight.get(fileName)
  if (pending) return pending

  const task = (async () => {
    const upstream = await downloadObject(fileName)

    if (upstream.status === 404) {
      await drain(upstream)
      throw thumbError("not-found", 404)
    }
    if (upstream.status !== 200) {
      await drain(upstream)
      throw thumbError("upstream", 502)
    }

    const contentType = upstream.headers.get("content-type") || ""
    if (!isImageMedia(fileName, contentType)) {
      await drain(upstream)
      throw thumbError("not-image", 415)
    }

    const declared = Number(upstream.headers.get("content-length") || 0)
    if (declared > MAX_SOURCE_BYTES) {
      await drain(upstream)
      throw thumbError("too-large", 413)
    }

    const source = Buffer.from(await upstream.arrayBuffer())
    if (source.byteLength > MAX_SOURCE_BYTES) {
      throw thumbError("too-large", 413)
    }

    const bytes = await makeJpegThumb(source)
    const etag = `"${createHash("sha1").update(bytes).digest("hex")}"`
    const thumb = { bytes, etag }
    remember(fileName, thumb)
    return thumb
  })()

  inflight.set(fileName, task)
  try {
    return await task
  } finally {
    inflight.delete(fileName)
  }
}

export async function streamThumb(
  request: Request,
  fileName: string,
  cacheControl = THUMB_CACHE_CONTROL
) {
  try {
    if (await isTrashed(fileName)) return new Response(null, { status: 404 })
    const thumb = await loadThumb(fileName)
    return thumbResponse(thumb, request, cacheControl)
  } catch (error) {
    const status =
      error && typeof error === "object" && "status" in error
        ? Number((error as ThumbError).status)
        : 500

    if (status === 404 || status === 502) {
      return Response.json({ error: "Could not open that file" }, { status })
    }
    if (status === 413 || status === 415) {
      return Response.json(
        { error: "Could not make a thumbnail" },
        { status }
      )
    }

    console.error("Could not make a thumbnail", error)
    return Response.json(
      { error: "Could not make a thumbnail" },
      { status: 500 }
    )
  }
}

export async function streamOwnerThumb(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  const fileName = new URL(request.url).searchParams.get("fileName")
  if (!fileName || !isSafeObjectKey(fileName)) {
    return Response.json({ error: "Missing file name" }, { status: 400 })
  }

  return streamThumb(request, fileName)
}
