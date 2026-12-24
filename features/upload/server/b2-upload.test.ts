/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

vi.mock("@/features/auth/server/dal", () => ({
  requireSession: async () => ({ idHash: "abc" }),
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

describe("uploadToB2", () => {
  test("uploads a file and returns the stored object", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("b2_authorize_account")) {
          return authorizeResponse()
        }
        if (String(url).includes("b2_get_upload_url")) {
          return jsonResponse({
            uploadUrl: "https://upload.b2.example",
            authorizationToken: "upload-token",
          })
        }
        return jsonResponse({
          fileId: "file-1",
          fileName: "2024-06-15/1-holiday.jpg",
          contentType: "image/jpeg",
          contentLength: 5,
          uploadTimestamp: 1718452800000,
        })
      })
    )

    const { uploadToB2 } = await import("@/features/upload/server/b2")
    await expect(
      uploadToB2({
        fileName: "holiday.jpg",
        contentType: "image/jpeg",
        body: Buffer.from("photo"),
        takenAt: 1718452800000,
      })
    ).resolves.toMatchObject({
      fileId: "file-1",
      fileName: "2024-06-15/1-holiday.jpg",
      contentType: "image/jpeg",
      contentLength: 5,
    })
  })

  test("retries once after a 401 and then uploads the file", async () => {
    let uploads = 0
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("b2_authorize_account")) {
        return authorizeResponse(
          fetchMock.mock.calls.filter(([called]) =>
            String(called).includes("b2_authorize_account")
          ).length === 1
            ? "token-1"
            : "token-2"
        )
      }
      if (String(url).includes("b2_get_upload_url")) {
        return jsonResponse({
          uploadUrl: "https://upload.b2.example",
          authorizationToken: "upload-token",
        })
      }
      uploads += 1
      if (uploads === 1) {
        return jsonResponse({ message: "expired" }, 401)
      }
      return jsonResponse({
        fileId: "file-1",
        fileName: "2024-06-15/1-holiday.jpg",
        contentType: "image/jpeg",
        contentLength: 5,
        uploadTimestamp: 1718452800000,
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    const { uploadToB2 } = await import("@/features/upload/server/b2")
    await expect(
      uploadToB2({
        fileName: "holiday.jpg",
        contentType: "image/jpeg",
        body: Buffer.from("photo"),
        takenAt: 1718452800000,
      })
    ).resolves.toMatchObject({ fileId: "file-1" })
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes("b2_authorize_account")
      )
    ).toHaveLength(2)
  })

  test("surfaces a Backblaze error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("b2_authorize_account")) {
          return authorizeResponse()
        }
        if (String(url).includes("b2_get_upload_url")) {
          return jsonResponse({
            uploadUrl: "https://upload.b2.example",
            authorizationToken: "upload-token",
          })
        }
        return jsonResponse({ message: "upload failed" }, 500)
      })
    )

    const { uploadToB2 } = await import("@/features/upload/server/b2")
    await expect(
      uploadToB2({
        fileName: "holiday.jpg",
        contentType: "image/jpeg",
        body: Buffer.from("photo"),
        takenAt: 1,
      })
    ).rejects.toThrow("upload failed")
  })
})

