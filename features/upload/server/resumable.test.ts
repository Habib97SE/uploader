/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"
import { createTempAuthDb, removeTempAuthDb, resetAuthState } from "@/test/auth-harness"

vi.mock("next/cache", () => ({ io: async () => undefined }))
const requireApiSession = vi.fn()
vi.mock("@/features/auth/server/dal", () => ({ requireApiSession: (...args: unknown[]) => requireApiSession(...args) }))
const storage = {
  startLargeUpload: vi.fn(), getUploadedFileInfo: vi.fn(), listLargeUploadParts: vi.fn(),
  finishLargeUpload: vi.fn(), getLargeUploadPartTarget: vi.fn(), cancelLargeUpload: vi.fn(),
}
vi.mock("@/lib/storage", async original => ({ ...await original<typeof import("@/lib/storage")>(), storage }))

const size = 100 * 1024 * 1024
const fingerprint = "a".repeat(64)
let temp = ""
beforeAll(async () => { temp = await createTempAuthDb("gallery-resume-") })
afterAll(async () => { await removeTempAuthDb(temp) })
beforeEach(async () => {
  await resetAuthState()
  requireApiSession.mockReset().mockResolvedValue(null)
  Object.values(storage).forEach(mock => mock.mockReset())
  storage.startLargeUpload.mockImplementation(async ({ objectKey }) => ({ fileId: "large-1", fileName: objectKey }))
  storage.getUploadedFileInfo.mockResolvedValue({ action: "start" })
  storage.listLargeUploadParts.mockResolvedValue([])
  storage.cancelLargeUpload.mockResolvedValue(undefined)
})
async function request(body: unknown, origin = "http://localhost:3000") {
  const { handleResumableUpload } = await import("./resumable")
  return handleResumableUpload(new Request("http://localhost:3000/api/upload/resume", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body) }))
}
async function start() {
  const response = await request({ action: "start", fileName: "clip.mp4", size, contentType: "video/mp4", fingerprint })
  expect(response.status).toBe(200)
  return response.json()
}

describe("durable multipart uploads", () => {
  test("requires a session and same origin", async () => {
    requireApiSession.mockResolvedValue(Response.json({ error: "Sign in required" }, { status: 401 }))
    expect((await request({ action: "start" })).status).toBe(401)
    expect((await request({ action: "start" }, "https://evil.example")).status).toBe(403)
    expect(storage.startLargeUpload).not.toHaveBeenCalled()
  })

  test("persists upload identity, reconciles parts, and rejects another file", async () => {
    const target = await start()
    storage.listLargeUploadParts.mockResolvedValue([{ partNumber: 1, contentLength: 10 * 1024 * 1024, contentSha1: "b".repeat(40) }])
    expect((await request({ action: "resume", sessionId: target.sessionId, fingerprint: "different" })).status).toBe(409)
    const resumed = await request({ action: "resume", sessionId: target.sessionId, fingerprint })
    expect(await resumed.json()).toMatchObject({ sessionId: target.sessionId, parts: [{ partNumber: 1 }] })
    expect(storage.startLargeUpload).toHaveBeenCalledTimes(1)
    storage.getLargeUploadPartTarget.mockRejectedValueOnce(new Error("network down"))
    expect((await request({ action: "part", sessionId: target.sessionId })).status).toBe(500)
    expect(storage.cancelLargeUpload).not.toHaveBeenCalled()
  })

  test("refuses incomplete parts and recovers a successful finish whose response was lost", async () => {
    const target = await start()
    expect((await request({ action: "complete", sessionId: target.sessionId })).status).toBe(409)
    expect(storage.finishLargeUpload).not.toHaveBeenCalled()
    storage.listLargeUploadParts.mockResolvedValue(Array.from({ length: 10 }, (_, index) => ({ partNumber: index + 1, contentLength: 10 * 1024 * 1024, contentSha1: "b".repeat(40) })))
    storage.finishLargeUpload.mockImplementationOnce(async () => {
      storage.getUploadedFileInfo.mockResolvedValue({ action: "upload", fileName: target.objectKey, fileId: "large-1", contentLength: size })
      throw new Error("response lost")
    })
    const finished = await request({ action: "complete", sessionId: target.sessionId })
    expect(finished.status).toBe(200)
    expect((await finished.json()).file.fileName).toBe(target.objectKey)
    const resumed = await request({ action: "resume", sessionId: target.sessionId, fingerprint })
    expect((await resumed.json()).file.fileName).toBe(target.objectKey)
    expect(storage.finishLargeUpload).toHaveBeenCalledTimes(1)
    expect(storage.cancelLargeUpload).not.toHaveBeenCalled()
  })

  test("cleans a session whose storage cancellation already succeeded", async () => {
    const target = await start()
    storage.getUploadedFileInfo.mockResolvedValue(null)
    const response = await request({ action: "cancel", sessionId: target.sessionId })
    expect(response.status).toBe(200)
    expect(storage.cancelLargeUpload).not.toHaveBeenCalled()
    const { getDb } = await import("@/lib/db")
    expect((await (await getDb()).execute("SELECT * FROM upload_sessions")).rows).toHaveLength(0)
  })

  test("expired sessions cannot resume and cleanup retries cancellation failures", async () => {
    const target = await start()
    const { getDb } = await import("@/lib/db")
    const db = await getDb()
    await db.execute("UPDATE upload_sessions SET expires_at = 0")
    expect((await request({ action: "resume", sessionId: target.sessionId, fingerprint })).status).toBe(410)
    const { expireUploadSessions } = await import("./resumable")
    storage.cancelLargeUpload.mockRejectedValueOnce(new Error("network down"))
    expect(await expireUploadSessions()).toEqual({ expired: 0, failed: 1 })
    expect(await expireUploadSessions()).toEqual({ expired: 1, failed: 0 })
    expect((await db.execute("SELECT * FROM upload_sessions")).rows).toHaveLength(0)
  })
})
