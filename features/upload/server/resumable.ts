import "server-only"

import { randomUUID } from "node:crypto"

import { requireApiSession } from "@/features/auth/server/dal"
import { AuthError } from "@/features/auth/server/errors"
import { assertSameOrigin, authErrorResponse, jsonError } from "@/features/auth/server/http"
import { getDb } from "@/lib/db"
import { buildObjectKey, storage } from "@/lib/storage"
import { isMedia } from "@/lib/media"
import { LARGE_UPLOAD_PART_BYTES, MAX_UPLOAD_BYTES, SIMPLE_UPLOAD_MAX_BYTES } from "@/features/upload/server/limits"
import { resolveClientTakenAt } from "@/features/upload/server/taken-at"

const SESSION_TTL_MS = 7 * 86_400_000

type Session = {
  id: string; file_id: string; object_key: string; fingerprint: string
  size: number; content_type: string; taken_at: number; part_size: number
  expires_at: number; state: string
}

class UploadError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

async function getUploadSession(id: unknown, fingerprint?: unknown) {
  if (typeof id !== "string") throw new UploadError("Missing upload session")
  const db = await getDb()
  const result = await db.execute({ sql: "SELECT * FROM upload_sessions WHERE id = ?", args: [id] })
  const session = result.rows[0] as unknown as Session | undefined
  if (!session) throw new UploadError("Upload session not found", 404)
  if (fingerprint !== undefined && session.fingerprint !== fingerprint) {
    throw new UploadError("Choose the same file to resume this upload", 409)
  }
  return session
}

async function completedFile(session: Session) {
  const info = await storage.getUploadedFileInfo(session.file_id)
  if (info?.action !== "upload") return null
  if (info.fileName !== session.object_key || info.contentLength !== session.size) {
    throw new UploadError("Uploaded file did not match the authorized file", 409)
  }
  const db = await getDb()
  await db.execute({ sql: "UPDATE upload_sessions SET state = 'complete' WHERE id = ?", args: [session.id] })
  return { fileName: session.object_key, fileId: session.file_id, contentLength: session.size }
}

function assertActive(session: Session) {
  if (session.state !== "active" || session.expires_at <= Date.now()) {
    throw new UploadError("This upload expired or was cancelled. Remove it and choose the file again.", 410)
  }
}

async function cancelSession(session: Session) {
  const db = await getDb()
  if (!(await storage.getUploadedFileInfo(session.file_id))) {
    await db.execute({ sql: "DELETE FROM upload_sessions WHERE id = ?", args: [session.id] })
    return { ok: true }
  }
  // Reconcile completion first: losing a finish response must not delete an original.
  const complete = await completedFile(session)
  if (complete) return { file: complete }
  await db.execute({ sql: "UPDATE upload_sessions SET state = 'cancelled' WHERE id = ? AND state = 'active'", args: [session.id] })
  await storage.cancelLargeUpload(session.file_id)
  await db.execute({ sql: "DELETE FROM upload_sessions WHERE id = ? AND state = 'cancelled'", args: [session.id] })
  return { ok: true }
}

export async function expireUploadSessions(now = Date.now(), limit = 20) {
  const db = await getDb()
  const result = await db.execute({
    sql: "SELECT * FROM upload_sessions WHERE (state = 'active' AND expires_at <= ?) OR state = 'cancelled' LIMIT ?",
    args: [now, limit],
  })
  let expired = 0
  let failed = 0
  for (const row of result.rows) {
    try {
      await cancelSession(row as unknown as Session)
      expired++
    } catch { failed++ }
  }
  // Completed records are retained through the resume window to reconcile lost responses.
  await db.execute({ sql: "DELETE FROM upload_sessions WHERE state = 'complete' AND expires_at <= ?", args: [now] })
  return { expired, failed }
}

export async function handleResumableUpload(request: Request) {
  try {
    assertSameOrigin(request)
    const unauthorized = await requireApiSession()
    if (unauthorized) return unauthorized
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") throw new UploadError("Invalid upload request")
    const db = await getDb()
    if (body.action === "start") {
      const size = Number(body.size)
      const name = typeof body.fileName === "string" ? body.fileName.trim() : ""
      const contentType = typeof body.contentType === "string" && body.contentType ? body.contentType : "b2/x-auto"
      if (!name || !isMedia(name, contentType)) throw new UploadError("Only photos and videos can be uploaded")
      if (!Number.isSafeInteger(size) || size < SIMPLE_UPLOAD_MAX_BYTES || size > MAX_UPLOAD_BYTES) {
        throw new UploadError("Invalid large file size")
      }
      if (typeof body.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(body.fingerprint)) {
        throw new UploadError("Invalid file identity")
      }
      const objectKey = buildObjectKey(name)
      const takenAt = resolveClientTakenAt(body.takenAt, body.lastModified)
      const started = await storage.startLargeUpload({ objectKey, contentType, takenAt })
      const id = randomUUID()
      const createdAt = Date.now()
      try {
        await db.execute({
          sql: `INSERT INTO upload_sessions (id, file_id, object_key, fingerprint, size,
            content_type, taken_at, part_size, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [id, started.fileId, started.fileName, body.fingerprint, size, contentType,
            takenAt, LARGE_UPLOAD_PART_BYTES, createdAt, createdAt + SESSION_TTL_MS],
        })
      } catch (error) {
        await storage.cancelLargeUpload(started.fileId).catch(() => undefined)
        throw error
      }
      return Response.json({ mode: "large", sessionId: id, fileId: started.fileId,
        objectKey: started.fileName, contentType, takenAt, partSize: LARGE_UPLOAD_PART_BYTES, parts: [] })
    }

    const session = await getUploadSession(body.sessionId, body.fingerprint)
    if (body.action === "cancel") return Response.json(await cancelSession(session))
    if (body.action === "resume" || body.action === "complete") {
      const file = await completedFile(session)
      if (file) return Response.json({ file })
    }
    assertActive(session)
    if (body.action === "resume") {
      return Response.json({ mode: "large", sessionId: session.id, fileId: session.file_id,
        objectKey: session.object_key, contentType: session.content_type,
        takenAt: session.taken_at, partSize: session.part_size,
        parts: await storage.listLargeUploadParts(session.file_id) })
    }
    if (body.action === "part") {
      return Response.json(await storage.getLargeUploadPartTarget(session.file_id))
    }
    if (body.action === "complete") {
      const parts = await storage.listLargeUploadParts(session.file_id)
      const expected = Math.ceil(session.size / session.part_size)
      const byNumber = new Map(parts.map(part => [part.partNumber, part]))
      const hashes: string[] = []
      for (let index = 1; index <= expected; index++) {
        const part = byNumber.get(index)
        const length = Math.min(session.part_size, session.size - (index - 1) * session.part_size)
        if (!part || part.contentLength !== length || !/^[a-f0-9]{40}$/i.test(part.contentSha1)) {
          throw new UploadError("Large upload is incomplete", 409)
        }
        hashes.push(part.contentSha1)
      }
      if (parts.length !== expected) throw new UploadError("Unexpected upload parts", 409)
      try {
        await storage.finishLargeUpload(session.file_id, hashes)
      } catch (error) {
        const file = await completedFile(session)
        if (file) return Response.json({ file })
        throw error
      }
      const file = await completedFile(session)
      if (!file) throw new UploadError("Upload could not be verified", 502)
      return Response.json({ file })
    }
    throw new UploadError("Unknown upload action")
  } catch (error) {
    if (error instanceof UploadError) return jsonError(error.message, error.status)
    if (error instanceof AuthError && error.message === "Invalid origin") return jsonError("Invalid origin", 403)
    return authErrorResponse(error, "Could not continue that upload", 500)
  }
}
