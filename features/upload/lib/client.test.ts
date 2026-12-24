import { afterEach, describe, expect, test, vi } from "vitest"

import {
  createUploadItems,
  formatBytes,
  isImageFile,
  isMediaFile,
  isVideoFile,
  splitMediaFiles,
  uploadWithProgress,
} from "@/features/upload/lib/client"

vi.mock("@/features/upload/lib/taken-at", () => ({
  readFileTakenAt: vi.fn(async () => 1_700_000_000_000),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("formatBytes", () => {
  test("formats byte sizes for the upload queue", () => {
    expect(formatBytes(0)).toBe("0 B")
    expect(formatBytes(512)).toBe("512 B")
    expect(formatBytes(1023)).toBe("1023 B")
    expect(formatBytes(1024)).toBe("1.0 KB")
    expect(formatBytes(2048)).toBe("2.0 KB")
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB")
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1.0 GB")
  })
})

describe("media detection", () => {
  test("keeps photos and videos and rejects other files", () => {
    const photo = new File(["photo"], "holiday.jpg", { type: "image/jpeg" })
    const video = new File(["video"], "clip.mp4", { type: "video/mp4" })
    const notes = new File(["notes"], "notes.txt", { type: "text/plain" })

    expect(isMediaFile(photo)).toBe(true)
    expect(splitMediaFiles([photo, video, notes])).toEqual({
      accepted: [photo, video],
      rejected: [notes],
    })
  })

  test("accepts media by extension when the browser omits the MIME type", () => {
    const heic = new File(["photo"], "scan.HEIC", { type: "" })
    const mov = new File(["video"], "clip.MOV", { type: "" })
    const pdf = new File(["doc"], "notes.pdf", { type: "" })

    expect(isImageFile(heic)).toBe(true)
    expect(isVideoFile(mov)).toBe(true)
    expect(isMediaFile(pdf)).toBe(false)
  })
})

describe("createUploadItems", () => {
  test("queues each file with a unique id", () => {
    const files = [
      new File(["a"], "a.jpg", { type: "image/jpeg" }),
      new File(["b"], "b.jpg", { type: "image/jpeg" }),
    ]
    const items = createUploadItems(files)

    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      file: files[0],
      status: "queued",
      progress: 0,
    })
    expect(items[0]?.id).not.toBe(items[1]?.id)
  })
})

type FakeXhrOptions = {
  status?: number
  response?: Record<string, unknown> | null
  failNetwork?: boolean
  progress?: boolean
}

function installFakeXhr(options: FakeXhrOptions = {}) {
  const sent: Array<{ url: string; headers: Record<string, string> }> = []

  class FakeXMLHttpRequest {
    status = options.status ?? 200
    response = options.response === undefined ? { fileId: "file-1" } : options.response
    responseType = ""
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = {
      onprogress: null,
    }
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    private url = ""
    private headers: Record<string, string> = {}

    open(_method: string, url: string) {
      this.url = url
    }

    setRequestHeader(name: string, value: string) {
      this.headers[name] = value
    }

    send() {
      sent.push({ url: this.url, headers: { ...this.headers } })
      queueMicrotask(() => {
        if (options.failNetwork) {
          this.onerror?.()
          return
        }
        if (options.progress !== false) {
          this.upload.onprogress?.({
            lengthComputable: true,
            loaded: 50,
            total: 100,
          } as ProgressEvent)
        }
        this.onload?.()
      })
    }
  }

  vi.stubGlobal("XMLHttpRequest", FakeXMLHttpRequest)
  return sent
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("uploadWithProgress", () => {
  test("uploads a small file and reports progress", async () => {
    const file = new File(["hello"], "holiday.jpg", { type: "image/jpeg" })
    const progress: number[] = []
    const xhrCalls = installFakeXhr()
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/upload/authorize") {
        return jsonResponse({
          mode: "simple",
          objectKey: "2024-06-15/1-holiday.jpg",
          contentType: "image/jpeg",
          takenAt: 1_700_000_000_000,
          uploadUrl: "https://b2.example/upload",
          authorizationToken: "token",
          encodedFileName: "2024-06-15/1-holiday.jpg",
        })
      }
      if (url === "/api/upload/complete") {
        return jsonResponse({
          file: { fileName: "2024-06-15/1-holiday.jpg" },
        })
      }
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal("fetch", fetchMock)

    await expect(
      uploadWithProgress(file, (value) => progress.push(value))
    ).resolves.toEqual({ fileName: "2024-06-15/1-holiday.jpg" })

    expect(progress[0]).toBe(0)
    expect(progress).toContain(50)
    expect(xhrCalls[0]?.headers.Authorization).toBe("token")
    expect(xhrCalls[0]?.headers["X-Bz-Content-Sha1"]).toMatch(/^[a-f0-9]{40}$/)
  })

  test("surfaces authorize API errors", async () => {
    const file = new File(["hello"], "holiday.jpg", { type: "image/jpeg" })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "Sign in required" }, 401))
    )

    await expect(uploadWithProgress(file, () => undefined)).rejects.toThrow(
      "Sign in required"
    )
  })

  test("fails when Backblaze omits a file id", async () => {
    const file = new File(["hello"], "holiday.jpg", { type: "image/jpeg" })
    installFakeXhr({ response: {} })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          mode: "simple",
          objectKey: "2024-06-15/1-holiday.jpg",
          contentType: "image/jpeg",
          takenAt: 1,
          uploadUrl: "https://b2.example/upload",
          authorizationToken: "token",
          encodedFileName: "2024-06-15/1-holiday.jpg",
        })
      )
    )

    await expect(uploadWithProgress(file, () => undefined)).rejects.toThrow(
      "Backblaze did not return a file id"
    )
  })

  test("fails when complete verification does not return a file name", async () => {
    const file = new File(["hello"], "holiday.jpg", { type: "image/jpeg" })
    installFakeXhr()
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/upload/authorize") {
          return jsonResponse({
            mode: "simple",
            objectKey: "2024-06-15/1-holiday.jpg",
            contentType: "image/jpeg",
            takenAt: 1,
            uploadUrl: "https://b2.example/upload",
            authorizationToken: "token",
            encodedFileName: "2024-06-15/1-holiday.jpg",
          })
        }
        return jsonResponse({})
      })
    )

    await expect(uploadWithProgress(file, () => undefined)).rejects.toThrow(
      "Upload could not be verified"
    )
  })

  test("uploads a large file in parts and finishes at 100%", async () => {
    const file = new File(["abcdefghij"], "clip.mp4", { type: "video/mp4" })
    const progress: number[] = []
    installFakeXhr({ response: { ok: true } })
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/upload/authorize") {
        return jsonResponse({
          mode: "large",
          objectKey: "2024-06-15/1-clip.mp4",
          fileId: "large-1",
          contentType: "video/mp4",
          takenAt: 1,
          partSize: 4,
        })
      }
      if (url === "/api/upload/part") {
        return jsonResponse({
          uploadUrl: "https://b2.example/part",
          authorizationToken: "part-token",
        })
      }
      if (url === "/api/upload/complete") {
        const body = JSON.parse(String(init?.body)) as { mode?: string }
        if (body.mode === "large") {
          return jsonResponse({ file: { fileName: "2024-06-15/1-clip.mp4" } })
        }
      }
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal("fetch", fetchMock)

    await expect(
      uploadWithProgress(file, (value) => progress.push(value))
    ).resolves.toEqual({ fileName: "2024-06-15/1-clip.mp4" })

    expect(progress.at(-1)).toBe(100)
    expect(
      fetchMock.mock.calls.filter(([url]) => url === "/api/upload/part")
    ).toHaveLength(3)
  })

  test("cancels a large upload when a part cannot be prepared", async () => {
    const file = new File(["abcdefghij"], "clip.mp4", { type: "video/mp4" })
    installFakeXhr({ response: { ok: true } })
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/upload/authorize") {
        return jsonResponse({
          mode: "large",
          objectKey: "2024-06-15/1-clip.mp4",
          fileId: "large-1",
          contentType: "video/mp4",
          takenAt: 1,
          partSize: 4,
        })
      }
      if (url === "/api/upload/part") {
        return jsonResponse({ error: "nope" }, 500)
      }
      if (url === "/api/upload/complete") {
        const body = JSON.parse(String(init?.body)) as { mode?: string }
        if (body.mode === "cancel") return jsonResponse({ ok: true })
      }
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal("fetch", fetchMock)

    await expect(uploadWithProgress(file, () => undefined)).rejects.toThrow(
      "nope"
    )
    expect(
      fetchMock.mock.calls.some(([, init]) =>
        String(init?.body).includes('"mode":"cancel"')
      )
    ).toBe(true)
  })

  test("reports network errors from the storage upload", async () => {
    const file = new File(["hello"], "holiday.jpg", { type: "image/jpeg" })
    installFakeXhr({ failNetwork: true })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          mode: "simple",
          objectKey: "2024-06-15/1-holiday.jpg",
          contentType: "image/jpeg",
          takenAt: 1,
          uploadUrl: "https://b2.example/upload",
          authorizationToken: "token",
          encodedFileName: "2024-06-15/1-holiday.jpg",
        })
      )
    )

    await expect(uploadWithProgress(file, () => undefined)).rejects.toThrow(
      "Network error while uploading"
    )
  })
})
