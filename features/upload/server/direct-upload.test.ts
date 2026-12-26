/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import {
  applyTestAuthEnv,
  restoreEnv,
  snapshotEnv,
} from "@/test/auth-env"

const requireApiSession = vi.fn()
const createDirectUploadTarget = vi.fn()
const startDirectLargeFile = vi.fn()
const getDirectUploadPartTarget = vi.fn()
const finishDirectLargeFile = vi.fn()
const cancelDirectLargeFile = vi.fn()
const getDirectFileInfo = vi.fn()

vi.mock("@/features/auth/server/dal", () => ({
  requireApiSession: (...args: unknown[]) => requireApiSession(...args),
}))

vi.mock("@/features/upload/server/b2-direct", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/upload/server/b2-direct")
  >()
  return {
    ...actual,
    createDirectUploadTarget: (...args: unknown[]) =>
      createDirectUploadTarget(...args),
    startDirectLargeFile: (...args: unknown[]) => startDirectLargeFile(...args),
    getDirectUploadPartTarget: (...args: unknown[]) =>
      getDirectUploadPartTarget(...args),
    finishDirectLargeFile: (...args: unknown[]) =>
      finishDirectLargeFile(...args),
    cancelDirectLargeFile: (...args: unknown[]) =>
      cancelDirectLargeFile(...args),
    getDirectFileInfo: (...args: unknown[]) => getDirectFileInfo(...args),
  }
})

const {
  handleUploadAuthorize,
  handleUploadComplete,
  handleUploadPart,
} = await import("@/features/upload/server/direct-upload")
const { MAX_UPLOAD_BYTES, SIMPLE_UPLOAD_MAX_BYTES } = await import(
  "@/features/upload/server/b2-direct"
)

const originalEnv = snapshotEnv()
const SHA1 = "a".repeat(40)
const OTHER_SHA1 = "b".repeat(40)

function jsonRequest(
  body: unknown,
  origin = "http://localhost:3000"
) {
  return new Request("http://localhost:3000/api/upload/authorize", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
    },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  applyTestAuthEnv()
  requireApiSession.mockReset()
  createDirectUploadTarget.mockReset()
  startDirectLargeFile.mockReset()
  getDirectUploadPartTarget.mockReset()
  finishDirectLargeFile.mockReset()
  cancelDirectLargeFile.mockReset()
  getDirectFileInfo.mockReset()
  requireApiSession.mockResolvedValue(null)
  cancelDirectLargeFile.mockResolvedValue(undefined)
  createDirectUploadTarget.mockResolvedValue({
    uploadUrl: "https://b2.example/upload",
    authorizationToken: "upload-token",
  })
})

afterEach(() => {
  restoreEnv(originalEnv)
})

describe("handleUploadAuthorize", () => {
  test("requires a session before validating the file", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )

    const response = await handleUploadAuthorize(
      jsonRequest({ fileName: "holiday.jpg", size: 12, contentType: "image/jpeg" })
    )

    expect(response.status).toBe(401)
    expect(createDirectUploadTarget).not.toHaveBeenCalled()
  })

  test("authorizes a small photo and returns a simple upload target", async () => {
    const response = await handleUploadAuthorize(
      jsonRequest({
        fileName: "holiday.jpg",
        size: 2048,
        contentType: "image/jpeg",
        takenAt: new Date(2019, 6, 4, 15, 16, 17).getTime(),
      })
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.mode).toBe("simple")
    expect(payload.objectKey).toMatch(/^\d{4}-\d{2}-\d{2}\/\d+-holiday\.jpg$/)
    expect(payload.contentType).toBe("image/jpeg")
    expect(payload.uploadUrl).toBe("https://b2.example/upload")
    expect(payload.authorizationToken).toBe("upload-token")
    expect(payload.encodedFileName).toBe(payload.objectKey)
  })

  test("starts a large upload when the file is at least 100 MB", async () => {
    startDirectLargeFile.mockResolvedValue({
      fileId: "large-1",
      fileName: "2024-06-15/1-clip.mp4",
    })

    const response = await handleUploadAuthorize(
      jsonRequest({
        fileName: "clip.mp4",
        size: SIMPLE_UPLOAD_MAX_BYTES,
        contentType: "video/mp4",
      })
    )
    const payload = await response.json()

    expect(payload).toMatchObject({
      mode: "large",
      fileId: "large-1",
      objectKey: "2024-06-15/1-clip.mp4",
      contentType: "video/mp4",
    })
    expect(createDirectUploadTarget).not.toHaveBeenCalled()
  })

  test("allows photos identified only by extension", async () => {
    const response = await handleUploadAuthorize(
      jsonRequest({
        fileName: "scan.HEIC",
        size: 100,
        contentType: "",
      })
    )

    expect(response.status).toBe(200)
    expect((await response.json()).contentType).toBe("b2/x-auto")
  })

  test("rejects missing names, empty bodies, oversized files, and non-media", async () => {
    await expect(
      handleUploadAuthorize(jsonRequest({ fileName: "  ", size: 10 })).then((r) =>
        r.json()
      )
    ).resolves.toEqual({ error: "Missing file name" })

    const empty = await handleUploadAuthorize(
      jsonRequest({ fileName: "holiday.jpg", size: 0, contentType: "image/jpeg" })
    )
    expect(empty.status).toBe(400)
    await expect(empty.json()).resolves.toEqual({ error: "Missing file body" })

    const huge = await handleUploadAuthorize(
      jsonRequest({
        fileName: "holiday.jpg",
        size: MAX_UPLOAD_BYTES + 1,
        contentType: "image/jpeg",
      })
    )
    await expect(huge.json()).resolves.toEqual({
      error: "That file is too large to upload",
    })

    const notes = await handleUploadAuthorize(
      jsonRequest({
        fileName: "notes.txt",
        size: 12,
        contentType: "text/plain",
      })
    )
    await expect(notes.json()).resolves.toEqual({
      error: "Only photos and videos can be uploaded",
    })
  })

  test("rejects a foreign origin", async () => {
    const response = await handleUploadAuthorize(
      jsonRequest(
        { fileName: "holiday.jpg", size: 12, contentType: "image/jpeg" },
        "https://evil.example"
      )
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ error: "Invalid origin" })
  })

  test("returns 500 for invalid JSON", async () => {
    const response = await handleUploadAuthorize(
      new Request("http://localhost:3000/api/upload/authorize", {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
        body: "{",
      })
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: "Invalid upload request",
    })
  })
})

describe("handleUploadPart", () => {
  test("requires a session and a file id", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )
    const unauthorized = await handleUploadPart(jsonRequest({ fileId: "large-1" }))
    expect(unauthorized.status).toBe(401)

    requireApiSession.mockResolvedValue(null)
    const missing = await handleUploadPart(jsonRequest({}))
    expect(missing.status).toBe(400)
    await expect(missing.json()).resolves.toEqual({
      error: "Missing large file id",
    })
  })

  test("returns a part upload target", async () => {
    getDirectUploadPartTarget.mockResolvedValue({
      uploadUrl: "https://b2.example/part",
      authorizationToken: "part-token",
    })

    const response = await handleUploadPart(jsonRequest({ fileId: "large-1" }))
    await expect(response.json()).resolves.toEqual({
      uploadUrl: "https://b2.example/part",
      authorizationToken: "part-token",
    })
  })
})

describe("handleUploadComplete", () => {
  const objectKey = "2024-06-15/1718452800000-holiday.jpg"

  test("requires a session", async () => {
    requireApiSession.mockResolvedValue(
      Response.json({ error: "Sign in required" }, { status: 401 })
    )

    const response = await handleUploadComplete(
      jsonRequest({ mode: "simple", objectKey, fileId: "file-1", size: 12 })
    )
    expect(response.status).toBe(401)
  })

  test("cancels a large upload", async () => {
    const response = await handleUploadComplete(
      jsonRequest({ mode: "cancel", fileId: "large-1" })
    )

    await expect(response.json()).resolves.toEqual({ ok: true })
    expect(cancelDirectLargeFile).toHaveBeenCalledWith("large-1")
  })

  test("rejects unsafe or malformed object keys", async () => {
    const traversal = await handleUploadComplete(
      jsonRequest({
        mode: "simple",
        objectKey: "2024-06-15/../secret.jpg",
        fileId: "file-1",
        size: 12,
      })
    )
    await expect(traversal.json()).resolves.toEqual({ error: "Invalid file name" })

    const malformed = await handleUploadComplete(
      jsonRequest({
        mode: "simple",
        objectKey: "holiday.jpg",
        fileId: "file-1",
        size: 12,
      })
    )
    await expect(malformed.json()).resolves.toEqual({
      error: "Invalid file name",
    })
  })

  test("verifies a simple upload against B2 file info", async () => {
    getDirectFileInfo.mockResolvedValue({
      action: "upload",
      fileId: "file-1",
      fileName: objectKey,
      contentType: "image/jpeg",
      contentLength: 12,
      uploadTimestamp: 1718452800000,
    })

    const response = await handleUploadComplete(
      jsonRequest({ mode: "simple", objectKey, fileId: "file-1", size: 12 })
    )

    await expect(response.json()).resolves.toEqual({
      file: {
        fileId: "file-1",
        fileName: objectKey,
        contentType: "image/jpeg",
        contentLength: 12,
        uploadedAt: 1718452800000,
      },
    })
  })

  test("rejects a simple upload that cannot be verified", async () => {
    const missingId = await handleUploadComplete(
      jsonRequest({ mode: "simple", objectKey, size: 12 })
    )
    await expect(missingId.json()).resolves.toEqual({
      error: "Missing uploaded file id",
    })

    getDirectFileInfo.mockResolvedValue({
      action: "upload",
      fileId: "file-1",
      fileName: "2024-06-15/1718452800000-other.jpg",
      contentLength: 12,
    })
    const mismatch = await handleUploadComplete(
      jsonRequest({ mode: "simple", objectKey, fileId: "file-1", size: 12 })
    )
    await expect(mismatch.json()).resolves.toEqual({
      error: "Uploaded file could not be verified",
    })

    getDirectFileInfo.mockResolvedValue({
      action: "upload",
      fileId: "file-1",
      fileName: objectKey,
      contentLength: 99,
    })
    const sizeMismatch = await handleUploadComplete(
      jsonRequest({ mode: "simple", objectKey, fileId: "file-1", size: 12 })
    )
    await expect(sizeMismatch.json()).resolves.toEqual({
      error: "Uploaded file size did not match",
    })
  })

  test("finishes a large upload when every part checksum is valid", async () => {
    finishDirectLargeFile.mockResolvedValue({
      fileId: "large-1",
      fileName: objectKey,
      contentType: "video/mp4",
      contentLength: 200,
      uploadedAt: 1718452800000,
    })

    const response = await handleUploadComplete(
      jsonRequest({
        mode: "large",
        objectKey,
        fileId: "large-1",
        size: 200,
        partSha1Array: [SHA1, OTHER_SHA1],
      })
    )

    await expect(response.json()).resolves.toEqual({
      file: {
        fileId: "large-1",
        fileName: objectKey,
        contentType: "video/mp4",
        contentLength: 200,
        uploadedAt: 1718452800000,
      },
    })
  })

  test("rejects incomplete large uploads and invalid SHA1 values", async () => {
    const incomplete = await handleUploadComplete(
      jsonRequest({
        mode: "large",
        objectKey,
        fileId: "large-1",
        partSha1Array: [SHA1],
      })
    )
    await expect(incomplete.json()).resolves.toEqual({
      error: "Large upload is incomplete",
    })

    const badSha = await handleUploadComplete(
      jsonRequest({
        mode: "large",
        objectKey,
        fileId: "large-1",
        partSha1Array: [SHA1, "not-a-sha1"],
      })
    )
    await expect(badSha.json()).resolves.toEqual({
      error: "Large upload checksum is invalid",
    })
  })

  test("accepts a large upload that already finished under the authorized name", async () => {
    finishDirectLargeFile.mockRejectedValue(new Error("already finished"))
    getDirectFileInfo.mockResolvedValue({
      action: "upload",
      fileId: "large-1",
      fileName: objectKey,
      contentType: "video/mp4",
      contentLength: 200,
      uploadTimestamp: 1718452800000,
    })

    const response = await handleUploadComplete(
      jsonRequest({
        mode: "large",
        objectKey,
        fileId: "large-1",
        size: 200,
        partSha1Array: [SHA1, OTHER_SHA1],
      })
    )

    expect(response.status).toBe(200)
    expect(cancelDirectLargeFile).not.toHaveBeenCalled()
  })

  test("cancels a large upload when finishing fails and the file cannot be recovered", async () => {
    finishDirectLargeFile.mockRejectedValue(new Error("finish failed"))
    getDirectFileInfo.mockResolvedValue(null)

    const response = await handleUploadComplete(
      jsonRequest({
        mode: "large",
        objectKey,
        fileId: "large-1",
        size: 200,
        partSha1Array: [SHA1, OTHER_SHA1],
      })
    )

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      error: "Could not finish upload",
    })
    expect(cancelDirectLargeFile).toHaveBeenCalledWith("large-1")
  })

  test("rejects a finished large file whose name does not match", async () => {
    finishDirectLargeFile.mockResolvedValue({
      fileId: "large-1",
      fileName: "2024-06-15/1718452800000-other.mp4",
      contentType: "video/mp4",
      contentLength: 200,
      uploadedAt: 1718452800000,
    })

    const response = await handleUploadComplete(
      jsonRequest({
        mode: "large",
        objectKey,
        fileId: "large-1",
        size: 200,
        partSha1Array: [SHA1, OTHER_SHA1],
      })
    )

    await expect(response.json()).resolves.toEqual({
      error: "Uploaded file did not match the authorized name",
    })
  })
})
