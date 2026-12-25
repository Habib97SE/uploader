/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

vi.mock("next/cache", () => ({
  io: async () => undefined,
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
  const { clearB2AuthCache } = await import("@/lib/b2")
  clearB2AuthCache()
})

describe("b2-direct 401 retry", () => {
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

    const { createDirectUploadTarget } = await import(
      "@/features/upload/server/b2-direct"
    )

    await expect(createDirectUploadTarget()).resolves.toEqual({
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

    const { createDirectUploadTarget } = await import(
      "@/features/upload/server/b2-direct"
    )

    await expect(createDirectUploadTarget()).rejects.toThrow("bucket is missing")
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

    const { getDirectFileInfo } = await import(
      "@/features/upload/server/b2-direct"
    )

    await expect(getDirectFileInfo("missing")).resolves.toBeNull()
  })
})
