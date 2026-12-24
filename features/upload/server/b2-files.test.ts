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

beforeEach(() => {
  requireSession.mockReset()
  requireSession.mockResolvedValue({ idHash: "abc" })
  process.env.BLACKBLAZE_BUCKET_KEY_ID = "key-id"
  process.env.BLACKBLAZE_BUCKET_APPLICATION_KEY = "app-key"
  process.env.BLACKBLAZE_BUCKET_ID = AUTH.bucketId
  process.env.BLACKBLAZE_BUCKET_NAME = AUTH.bucketName
})

afterEach(async () => {
  vi.unstubAllGlobals()
  const { clearB2AuthCache } = await import("@/features/upload/server/b2")
  clearB2AuthCache()
})

describe("listB2Files", () => {
  test("requires a session before talking to Backblaze", async () => {
    requireSession.mockRejectedValue(new Error("NEXT_REDIRECT"))
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const { listB2Files } = await import("@/features/upload/server/b2")

    await expect(listB2Files()).rejects.toThrow("NEXT_REDIRECT")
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

    const { listB2Files } = await import("@/features/upload/server/b2")
    const files = await listB2Files()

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

    const { listB2Files } = await import("@/features/upload/server/b2")
    await expect(listB2Files()).resolves.toEqual([])
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes("b2_authorize_account")
      )
    ).toHaveLength(2)
  })
})

describe("downloadB2File", () => {
  test("requires a session and rejects unsafe keys", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const { downloadB2File } = await import("@/features/upload/server/b2")

    requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"))
    await expect(
      downloadB2File("2024-06-15/1-holiday.jpg")
    ).rejects.toThrow("NEXT_REDIRECT")

    requireSession.mockResolvedValue({ idHash: "abc" })
    await expect(downloadB2File("../secret.jpg")).rejects.toThrow(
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

    const { downloadB2File } = await import("@/features/upload/server/b2")
    const response = await downloadB2File("2024-06-15/1-holiday photo.jpg")

    expect(response.status).toBe(200)
    await expect(response.text()).resolves.toBe("bytes")
  })
})
