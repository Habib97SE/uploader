/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const requireSession = vi.fn()

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("@/features/auth/server/dal", () => ({
  requireSession: (...args: unknown[]) => requireSession(...args),
}))

const AUTH = {
  authorizationToken: "token-1",
  apiUrl: "https://api.b2.example",
  downloadUrl: "https://f.b2.example",
  bucketId: "bucket-1",
  bucketName: "gallery",
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function authorizeResponse(token = AUTH.authorizationToken) {
  return jsonResponse({
    authorizationToken: token,
    apiInfo: {
      storageApi: {
        apiUrl: AUTH.apiUrl,
        downloadUrl: AUTH.downloadUrl,
        bucketId: AUTH.bucketId,
        bucketName: AUTH.bucketName,
      },
    },
  })
}

async function createStorage() {
  const { BackblazeB2Storage } = await import("@/lib/storage/backblaze-b2")
  return new BackblazeB2Storage()
}

beforeEach(() => {
  requireSession.mockReset()
  requireSession.mockResolvedValue({ idHash: "abc" })
  process.env.BLACKBLAZE_BUCKET_KEY_ID = "key-id"
  process.env.BLACKBLAZE_BUCKET_APPLICATION_KEY = "app-key"
  process.env.BLACKBLAZE_BUCKET_ID = AUTH.bucketId
  process.env.BLACKBLAZE_BUCKET_NAME = AUTH.bucketName
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("encodeB2FileName", () => {
  test("encodes reserved characters but keeps path separators", async () => {
    const { encodeB2FileName } = await import("@/lib/storage/backblaze-b2")
    expect(encodeB2FileName("2024-06-15/1718452800000-holiday photo.jpg")).toBe(
      "2024-06-15/1718452800000-holiday%20photo.jpg"
    )
  })

  test("encodes unicode and hash characters", async () => {
    const { encodeB2FileName } = await import("@/lib/storage/backblaze-b2")
    expect(encodeB2FileName("2024-06-15/café#1.jpg")).toBe(
      "2024-06-15/caf%C3%A9%231.jpg"
    )
  })
})

describe("getAuthorizeUrl", () => {
  const originalUrl = process.env.BLACKBLAZE_AUTHORIZE_URL

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.BLACKBLAZE_AUTHORIZE_URL
    else process.env.BLACKBLAZE_AUTHORIZE_URL = originalUrl
  })

  test("defaults to the Backblaze authorize endpoint", async () => {
    const { getAuthorizeUrl } = await import("@/lib/storage/backblaze-b2")
    delete process.env.BLACKBLAZE_AUTHORIZE_URL
    expect(getAuthorizeUrl()).toBe(
      "https://api.backblazeb2.com/b2api/v3/b2_authorize_account"
    )
  })

  test("allows a loopback mock outside production", async () => {
    const { getAuthorizeUrl } = await import("@/lib/storage/backblaze-b2")
    process.env.BLACKBLAZE_AUTHORIZE_URL =
      "http://127.0.0.1:3199/b2api/v3/b2_authorize_account"
    expect(getAuthorizeUrl()).toBe(
      "http://127.0.0.1:3199/b2api/v3/b2_authorize_account"
    )
  })

  test("rejects a non-Backblaze authorize host", async () => {
    const { getAuthorizeUrl } = await import("@/lib/storage/backblaze-b2")
    process.env.BLACKBLAZE_AUTHORIZE_URL = "https://evil.example/authorize"
    expect(() => getAuthorizeUrl()).toThrow(
      "BLACKBLAZE_AUTHORIZE_URL must be the Backblaze authorize endpoint"
    )
  })
})

describe("listFiles", () => {
  test("requires a session before talking to Backblaze", async () => {
    requireSession.mockRejectedValue(new Error("NEXT_REDIRECT"))
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const storage = await createStorage()

    await expect(storage.listFiles()).rejects.toThrow("NEXT_REDIRECT")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test("parses stored taken-at values and skips folders", async () => {
    const takenAt = new Date(2019, 6, 4, 15, 16, 17).getTime()
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("b2_authorize_account")) {
          return authorizeResponse()
        }
        return jsonResponse({
          files: [
            {
              action: "upload",
              fileId: "old",
              fileName: "2024-06-15/1-old.jpg",
              contentType: "image/jpeg",
              contentLength: 10,
              uploadTimestamp: 100,
              fileInfo: { "taken-at": String(takenAt) },
            },
            {
              action: "upload",
              fileId: "folder",
              fileName: "2024-06-15/",
              uploadTimestamp: 200,
            },
            {
              action: "hide",
              fileId: "hidden",
              fileName: "2024-06-15/2-hidden.jpg",
              uploadTimestamp: 300,
            },
            {
              action: "upload",
              fileId: "new",
              fileName: "2024-06-16/2-new.jpg",
              contentLength: 20,
              uploadTimestamp: 400,
            },
          ],
        })
      })
    )

    const storage = await createStorage()
    const files = await storage.listFiles()

    expect(files.map((file) => file.fileId)).toEqual(["old", "new"])
    expect(files[0]).toMatchObject({
      fileId: "old",
      takenAt,
      uploadedAt: 100,
    })
    expect(files[1]).toMatchObject({
      fileId: "new",
      takenAt: 0,
      contentType: "b2/x-auto",
    })
  })

  test("retries listing once after a Backblaze 401", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("b2_authorize_account")) {
        return authorizeResponse(
          fetchMock.mock.calls.filter(([called]) =>
            String(called).includes("b2_authorize_account")
          ).length === 1
            ? "token-1"
            : "token-2"
        )
      }

      const token = (init?.headers as Record<string, string>).Authorization
      if (token === "token-1") {
        return jsonResponse({ message: "expired" }, 401)
      }
      return jsonResponse({ files: [] })
    })
    vi.stubGlobal("fetch", fetchMock)

    const storage = await createStorage()
    await expect(storage.listFiles()).resolves.toEqual([])
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes("b2_authorize_account")
      )
    ).toHaveLength(2)
  })
})

describe("listObjects", () => {
  test("lists the bucket without a gallery session", async () => {
    requireSession.mockRejectedValue(new Error("NEXT_REDIRECT"))
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("b2_authorize_account")) {
          return authorizeResponse()
        }
        return jsonResponse({ files: [], nextFileName: null })
      })
    )
    const storage = await createStorage()

    await expect(storage.listObjects()).resolves.toEqual([])
    expect(requireSession).not.toHaveBeenCalled()
  })
})

describe("downloadFile", () => {
  test("requires a session and rejects unsafe keys", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const storage = await createStorage()

    requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"))
    await expect(
      storage.downloadFile("2024-06-15/1-holiday.jpg")
    ).rejects.toThrow("NEXT_REDIRECT")

    requireSession.mockResolvedValue({ idHash: "abc" })
    await expect(storage.downloadFile("../secret.jpg")).rejects.toThrow(
      "Invalid file name"
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test("downloads a safe object key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("b2_authorize_account")) {
          return authorizeResponse()
        }
        return new Response("bytes", {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        })
      })
    )

    const storage = await createStorage()
    const response = await storage.downloadFile("2024-06-15/1-holiday photo.jpg")

    expect(response.status).toBe(200)
    await expect(response.text()).resolves.toBe("bytes")
  })

  test("forwards a byte range on download", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("b2_authorize_account")) {
        return authorizeResponse()
      }
      expect(init?.headers).toEqual(expect.objectContaining({ Range: "bytes=0-1" }))
      return new Response("vi", {
        status: 206,
        headers: {
          "content-type": "video/mp4",
          "content-range": "bytes 0-1/12",
        },
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    const storage = await createStorage()
    const response = await storage.downloadFile(
      "2024-06-16/1-clip.mp4",
      "bytes=0-1"
    )

    expect(response.status).toBe(206)
    const downloadCall = fetchMock.mock.calls.find(
      ([url]) => !String(url).includes("b2_authorize_account")
    )
    expect(downloadCall?.[1]).toEqual(
      expect.objectContaining({
        headers: expect.objectContaining({ Range: "bytes=0-1" }),
      })
    )
  })
})

describe("deleteFile", () => {
  test("requires a session and rejects unsafe keys", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const storage = await createStorage()

    requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"))
    await expect(
      storage.deleteFile("2024-06-15/1-holiday.jpg", "holiday-1")
    ).rejects.toThrow("NEXT_REDIRECT")

    requireSession.mockResolvedValue({ idHash: "abc" })
    await expect(
      storage.deleteFile("../secret.jpg", "holiday-1")
    ).rejects.toThrow("Invalid file name")
    await expect(
      storage.deleteFile("2024-06-15/1-holiday.jpg", "")
    ).rejects.toThrow("Invalid file id")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test("deletes a file version", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("b2_authorize_account")) {
        return authorizeResponse()
      }
      expect(String(url)).toContain("b2_delete_file_version")
      expect(JSON.parse(String(init?.body))).toEqual({
        fileName: "2024-06-15/1-holiday.jpg",
        fileId: "holiday-1",
      })
      return jsonResponse({
        fileId: "holiday-1",
        fileName: "2024-06-15/1-holiday.jpg",
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    const storage = await createStorage()
    await expect(
      storage.deleteFile("2024-06-15/1-holiday.jpg", "holiday-1")
    ).resolves.toBeUndefined()
  })
})

describe("upload 401 retry", () => {
  test("retries once after a 401 and returns the upload target", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("b2_authorize_account")) {
        return authorizeResponse(
          fetchMock.mock.calls.filter(([called]) =>
            String(called).includes("b2_authorize_account")
          ).length === 1
            ? "token-1"
            : "token-2"
        )
      }

      const token = (init?.headers as Record<string, string>).Authorization
      if (token === "token-1") {
        return jsonResponse({ message: "expired" }, 401)
      }
      return jsonResponse({
        uploadUrl: "https://upload.b2.example",
        authorizationToken: "upload-token",
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    const storage = await createStorage()

    await expect(storage.createSimpleUploadTarget()).resolves.toEqual({
      uploadUrl: "https://upload.b2.example",
      authorizationToken: "upload-token",
    })
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes("b2_authorize_account")
      )
    ).toHaveLength(2)
    expect(fetchMock.mock.calls.at(-1)?.[1]).toMatchObject({
      headers: expect.objectContaining({ Authorization: "token-2" }),
    })
  })

  test("surfaces the Backblaze error after the retry also fails", async () => {
    let uploadUrlCalls = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("b2_authorize_account")) {
          return authorizeResponse()
        }
        uploadUrlCalls += 1
        if (uploadUrlCalls === 1) {
          return jsonResponse({ message: "expired" }, 401)
        }
        return jsonResponse({ message: "bucket is missing" }, 400)
      })
    )

    const storage = await createStorage()

    await expect(storage.createSimpleUploadTarget()).rejects.toThrow(
      "bucket is missing"
    )
  })

  test("returns null when file info is missing after a successful retry path", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("b2_authorize_account")) {
          return authorizeResponse()
        }
        return jsonResponse({ message: "not found" }, 404)
      })
    )

    const storage = await createStorage()

    await expect(storage.getUploadedFileInfo("missing")).resolves.toBeNull()
  })
})

describe("reliable maintenance storage operations", () => {
  test("paginates uploaded parts beyond the provider's 1000-part page", async () => {
    const storage = await createStorage()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(authorizeResponse())
      .mockResolvedValueOnce(jsonResponse({ parts: [{ partNumber: 1, contentLength: 10, contentSha1: "a".repeat(40) }], nextPartNumber: 1001 }))
      .mockResolvedValueOnce(jsonResponse({ parts: [{ partNumber: 1001, contentLength: 5, contentSha1: "b".repeat(40) }], nextPartNumber: null }))
    vi.stubGlobal("fetch", fetchMock)
    expect(await storage.listLargeUploadParts("large-1")).toHaveLength(2)
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ fileId: "large-1", startPartNumber: 1001, maxPartCount: 1000 })
  })

  test("accepts an already-deleted version when retrying purge without an owner session", async () => {
    const storage = await createStorage()
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(authorizeResponse())
      .mockResolvedValueOnce(jsonResponse({ code: "file_not_present", message: "File not present" }, 400)))
    await expect(storage.deleteObject("2024-06-15/1-photo.jpg", "deleted-id")).resolves.toBeUndefined()
    expect(requireSession).not.toHaveBeenCalled()
  })

  test("does not silently acknowledge an unsuccessful cancellation", async () => {
    const storage = await createStorage()
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(authorizeResponse())
      .mockResolvedValueOnce(jsonResponse({ message: "Temporarily unavailable" }, 503)))
    await expect(storage.cancelLargeUpload("large-1")).rejects.toThrow("Temporarily unavailable")
  })
})
