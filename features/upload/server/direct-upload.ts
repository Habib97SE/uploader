import { requireApiSession } from "@/features/auth/server/dal"
import { AuthError } from "@/features/auth/server/errors"
import { assertSameOrigin, jsonError } from "@/features/auth/server/http"
import {
  buildObjectKey,
  isSafeObjectKey,
} from "@/lib/b2"
import { isMedia } from "@/lib/media"
import {
  cancelDirectLargeFile,
  createDirectUploadTarget,
  encodeDirectFileName,
  finishDirectLargeFile,
  getDirectFileInfo,
  getDirectUploadPartTarget,
  LARGE_UPLOAD_PART_BYTES,
  MAX_UPLOAD_BYTES,
  SIMPLE_UPLOAD_MAX_BYTES,
  startDirectLargeFile,
} from "@/features/upload/server/b2-direct"
import { resolveClientTakenAt } from "@/features/upload/server/taken-at"

const OBJECT_KEY = /^\d{4}-\d{2}-\d{2}\/\d+-.+/
const SHA1 = /^[a-f0-9]{40}$/i

function normalizeContentType(value: unknown) {
  const contentType = typeof value === "string" ? value.trim() : ""
  if (!contentType || contentType === "application/octet-stream") {
    return "b2/x-auto"
  }
  return contentType
}

function isAllowedUpload(fileName: string, contentType: string) {
  return isMedia(fileName, contentType)
}

async function readJson(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown>
  } catch {
    throw new Error("Invalid upload request")
  }
}

function uploadFailure(error: unknown, fallback: string) {
  if (error instanceof AuthError && error.message === "Invalid origin") {
    return jsonError("Invalid origin", 403)
  }
  if (error instanceof Error && error.message === "Invalid upload request") {
    return jsonError("Invalid upload request", 400)
  }
  console.error(fallback, error)
  return jsonError(fallback, 500)
}

export async function handleUploadAuthorize(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  try {
    assertSameOrigin(request)
    const body = await readJson(request)
    const fileName =
      typeof body.fileName === "string" ? body.fileName.trim() : ""
    const size = Number(body.size)
    const contentType = normalizeContentType(body.contentType)

    if (!fileName) {
      return jsonError("Missing file name", 400)
    }
    if (!Number.isFinite(size) || size <= 0) {
      return jsonError("Missing file body", 400)
    }
    if (size > MAX_UPLOAD_BYTES) {
      return jsonError("That file is too large to upload", 400)
    }
    if (!isAllowedUpload(fileName, contentType)) {
      return jsonError("Only photos and videos can be uploaded", 400)
    }

    const objectKey = buildObjectKey(fileName)
    const takenAt = resolveClientTakenAt(body.takenAt, body.lastModified)

    if (size < SIMPLE_UPLOAD_MAX_BYTES) {
      const target = await createDirectUploadTarget()
      return Response.json({
        mode: "simple",
        objectKey,
        contentType,
        takenAt,
        uploadUrl: target.uploadUrl,
        authorizationToken: target.authorizationToken,
        encodedFileName: encodeDirectFileName(objectKey),
      })
    }

    const started = await startDirectLargeFile({
      objectKey,
      contentType,
      takenAt,
    })

    return Response.json({
      mode: "large",
      objectKey: started.fileName,
      fileId: started.fileId,
      contentType,
      takenAt,
      partSize: LARGE_UPLOAD_PART_BYTES,
    })
  } catch (error) {
    return uploadFailure(error, "Could not start upload")
  }
}

export async function handleUploadPart(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  try {
    assertSameOrigin(request)
    const body = await readJson(request)
    const fileId = typeof body.fileId === "string" ? body.fileId : ""
    if (!fileId) {
      return jsonError("Missing large file id", 400)
    }

    const target = await getDirectUploadPartTarget(fileId)
    return Response.json(target)
  } catch (error) {
    return uploadFailure(error, "Could not prepare that upload part")
  }
}

export async function handleUploadComplete(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  let largeFileId = ""

  try {
    assertSameOrigin(request)
    const body = await readJson(request)

    if (body.mode === "cancel") {
      const fileId = typeof body.fileId === "string" ? body.fileId : ""
      if (!fileId) {
        return jsonError("Missing large file id", 400)
      }
      await cancelDirectLargeFile(fileId)
      return Response.json({ ok: true })
    }

    const objectKey = typeof body.objectKey === "string" ? body.objectKey : ""
    const size = Number(body.size)

    if (!isSafeObjectKey(objectKey) || !OBJECT_KEY.test(objectKey)) {
      return jsonError("Invalid file name", 400)
    }

    if (body.mode === "large") {
      largeFileId = typeof body.fileId === "string" ? body.fileId : ""
      const partSha1Array = Array.isArray(body.partSha1Array)
        ? body.partSha1Array.filter((value): value is string => typeof value === "string")
        : []

      if (!largeFileId || partSha1Array.length < 2) {
        return jsonError("Large upload is incomplete", 400)
      }
      if (partSha1Array.some((value) => !SHA1.test(value))) {
        return jsonError("Large upload checksum is invalid", 400)
      }

      try {
        const finished = await finishDirectLargeFile(largeFileId, partSha1Array)
        if (finished.fileName !== objectKey) {
          return jsonError("Uploaded file did not match the authorized name", 400)
        }
        return Response.json({ file: finished })
      } catch (error) {
        const info = await getDirectFileInfo(largeFileId).catch(() => null)
        if (info?.action === "upload" && info.fileName === objectKey) {
          return Response.json({
            file: {
              fileId: info.fileId,
              fileName: info.fileName,
              contentType: info.contentType || "b2/x-auto",
              contentLength: info.contentLength ?? size,
              uploadedAt: info.uploadTimestamp ?? Date.now(),
            },
          })
        }
        throw error
      }
    }

    const fileId = typeof body.fileId === "string" ? body.fileId : ""
    if (!fileId) {
      return jsonError("Missing uploaded file id", 400)
    }

    const info = await getDirectFileInfo(fileId)
    if (!info || info.action !== "upload" || info.fileName !== objectKey) {
      return jsonError("Uploaded file could not be verified", 400)
    }
    if (Number.isFinite(size) && size > 0 && info.contentLength !== size) {
      return jsonError("Uploaded file size did not match", 400)
    }

    return Response.json({
      file: {
        fileId: info.fileId,
        fileName: info.fileName,
        contentType: info.contentType || "b2/x-auto",
        contentLength: info.contentLength ?? size,
        uploadedAt: info.uploadTimestamp ?? Date.now(),
      },
    })
  } catch (error) {
    if (largeFileId) {
      await cancelDirectLargeFile(largeFileId).catch(() => undefined)
    }
    return uploadFailure(error, "Could not finish upload")
  }
}
