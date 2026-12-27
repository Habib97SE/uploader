import { requireApiSession } from "@/features/auth/server/dal"
import {
  attachmentDisposition,
  namedAttachmentDisposition,
  parseDownloadFileNames,
} from "@/features/files/lib/download"
import { ZIP_DOWNLOAD_NAME } from "@/features/files/lib/zip"
import {
  normalizeContentRange,
  requestedByteRange,
  resolveByteRange,
  unsatisfiedContentRange,
} from "@/features/files/lib/range"
import {
  downloadFile,
  downloadObject,
  isSafeObjectKey,
  listFiles,
} from "@/features/files/server"
import { zipDownloadStream } from "@/features/files/server/zip"
import { isInlineSafeType } from "@/lib/media"

type StreamOptions = {
  head?: boolean
}

function totalSize(upstream: Response) {
  const contentRange = normalizeContentRange(upstream.headers.get("content-range"))
  const total = contentRange?.split("/")[1]
  if (total && total !== "*") return total
  return upstream.headers.get("content-length")
}

function rangeNotSatisfiable(upstream: Response, size?: string | null) {
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Range":
      normalizeContentRange(upstream.headers.get("content-range"), size) ||
      unsatisfiedContentRange(size ?? null),
  })
  return new Response(null, { status: 416, headers })
}

async function drain(response: Response) {
  if (!response.body) return
  await response.arrayBuffer()
}

function sliceBody(
  body: ReadableStream<Uint8Array> | null,
  start: number,
  end: number
) {
  if (!body) return null
  if (start === 0 && end === Number.POSITIVE_INFINITY) return body

  let offset = 0
  let remaining = end - start + 1

  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        if (remaining <= 0) return

        let view = chunk
        if (offset < start) {
          const skip = Math.min(start - offset, view.byteLength)
          offset += skip
          view = view.subarray(skip)
        }

        if (view.byteLength === 0) return

        const take = Math.min(view.byteLength, remaining)
        controller.enqueue(view.subarray(0, take))
        offset += take
        remaining -= take

        if (remaining <= 0) controller.terminate()
      },
    })
  )
}

export async function streamedFileResponse(
  upstream: Response,
  options: {
    contentType: string
    disposition: string
    head?: boolean
    ranges?: boolean
    range?: string | null
  }
) {
  const size = totalSize(upstream)

  if (upstream.status === 416) {
    if (options.head) await drain(upstream)
    return rangeNotSatisfiable(upstream, size)
  }

  if (upstream.status !== 200 && upstream.status !== 206) {
    if (options.head) await drain(upstream)
    return Response.json(
      { error: "Could not open that file" },
      { status: upstream.status === 404 ? 404 : 502 }
    )
  }

  const headers = new Headers({
    "Content-Type": options.contentType,
    "Cache-Control": "private, no-store",
    "Content-Disposition": options.disposition,
  })

  if (options.ranges) {
    headers.set("Accept-Ranges", "bytes")
  }

  const requested =
    options.ranges && options.range && size
      ? resolveByteRange(options.range, Number(size))
      : options.ranges && options.range
        ? null
        : undefined

  if (requested === null) {
    await drain(upstream)
    return rangeNotSatisfiable(upstream, size)
  }

  // Backblaze answers `Range: bytes=0-` with 200 and the whole object. Players
  // send that open range first, and they read the total size from Content-Range.
  const synthesizePartial =
    Boolean(options.ranges && requested && upstream.status === 200 && size)
  const status = synthesizePartial ? 206 : upstream.status
  const bodyStart = synthesizePartial && requested ? requested.start : 0
  const bodyEnd =
    synthesizePartial && requested ? requested.end : Number.POSITIVE_INFINITY
  const bodyLength =
    synthesizePartial && requested
      ? requested.end - requested.start + 1
      : Number(upstream.headers.get("content-length") || size || 0)

  if (options.ranges) {
    if (synthesizePartial && requested && size) {
      headers.set(
        "Content-Range",
        `bytes ${requested.start}-${requested.end}/${size}`
      )
    } else {
      const contentRange = normalizeContentRange(
        upstream.headers.get("content-range")
      )
      if (contentRange) headers.set("Content-Range", contentRange)
    }
  }

  if (options.head) {
    await drain(upstream)
    const length = options.ranges ? size : String(bodyLength || "")
    if (length) headers.set("Content-Length", length)
    // Next.js strips Content-Length. Without a length or Connection: close,
    // HTTP/1.1 clients wait forever for a HEAD response to finish.
    headers.set("Connection", "close")
    headers.delete("Content-Range")
    return new Response(null, { status: 200, headers })
  }

  if (bodyLength > 0) headers.set("Content-Length", String(bodyLength))

  const body =
    synthesizePartial
      ? sliceBody(upstream.body, bodyStart, bodyEnd)
      : upstream.body

  return new Response(body, { status, headers })
}

export async function streamOwnerFile(
  request: Request,
  mode: "preview" | "download",
  options: StreamOptions = {}
) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  const fileName = new URL(request.url).searchParams.get("fileName")

  if (!fileName || !isSafeObjectKey(fileName)) {
    return Response.json({ error: "Missing file name" }, { status: 400 })
  }

  const ranges = mode === "preview"
  const range =
    ranges && !options.head
      ? requestedByteRange(request.headers.get("range"))
      : options.head && ranges
        ? "bytes=0-0"
        : null

  try {
    const response = await downloadFile(fileName, range)

    if (mode === "download") {
      const contentType =
        response.headers.get("content-type") || "application/octet-stream"
      return streamedFileResponse(response, {
        contentType,
        disposition: attachmentDisposition(fileName),
        head: options.head,
      })
    }

    const contentType = response.headers.get("content-type") || ""
    const inline = isInlineSafeType(contentType)

    return streamedFileResponse(response, {
      contentType: inline ? contentType : "application/octet-stream",
      disposition: inline ? "inline" : "attachment",
      head: options.head,
      ranges: true,
      range,
    })
  } catch (error) {
    console.error("Could not open that file", error)
    return Response.json({ error: "Could not open that file" }, { status: 500 })
  }
}

export async function streamOwnerDownload(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  const requested = new URL(request.url).searchParams.getAll("fileName")
  if (requested.length <= 1) {
    return streamOwnerFile(request, "download")
  }

  const parsed = parseDownloadFileNames(requested)
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 })
  }
  if (parsed.fileNames.some((fileName) => !isSafeObjectKey(fileName))) {
    return Response.json({ error: "Missing file name" }, { status: 400 })
  }
  if (parsed.fileNames.length === 1) {
    return streamOwnerFile(request, "download")
  }

  try {
    const catalog = await listFiles()
    const present = new Set(catalog.map((file) => file.fileName))
    if (parsed.fileNames.some((fileName) => !present.has(fileName))) {
      return Response.json({ error: "Could not open that file" }, { status: 404 })
    }

    return new Response(
      zipDownloadStream(
        parsed.fileNames.map((fileName) => ({
          name: fileName,
          open: () => downloadObject(fileName),
        }))
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Cache-Control": "private, no-store",
          "Content-Disposition": namedAttachmentDisposition(ZIP_DOWNLOAD_NAME),
        },
      }
    )
  } catch (error) {
    console.error("Could not open that file", error)
    return Response.json({ error: "Could not open that file" }, { status: 500 })
  }
}
