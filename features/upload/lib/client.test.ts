import { afterEach, describe, expect, test, vi } from "vitest"

import {
  createUploadItems,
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

describe("resuming completed parts", () => {
  test("keeps a failed upload checkpoint and skips a verified part on retry", async () => {
    const { uploadResumableWithProgress } = await import("./client")
    const file = new File(["abcdefghij"], "resumable-test.mp4", { type: "video/mp4", lastModified: 1 })
    const uploads = installFakeXhr({ response: { ok: true } })
    let failed = false
    let starts = 0
    let partRequests = 0
    const hash = Buffer.from(await crypto.subtle.digest("SHA-1", new TextEncoder().encode("abcd"))).toString("hex")
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      if (body.action === "start") {
        starts++
        return jsonResponse({ mode: "large", sessionId: "resume-client-1", partSize: 4, parts: [] })
      }
      if (body.action === "resume") {
        return jsonResponse({ mode: "large", sessionId: "resume-client-1", partSize: 4,
          parts: [{ partNumber: 1, contentLength: 4, contentSha1: hash }] })
      }
      if (body.action === "part") {
        partRequests++
        if (!failed && partRequests === 2) { failed = true; return jsonResponse({ error: "Sign in again" }, 401) }
        return jsonResponse({ uploadUrl: "https://b2.example/part", authorizationToken: "token" })
      }
      if (body.action === "complete") return jsonResponse({ file: { fileName: "stored-resumed.mp4" } })
      throw new Error(`Unexpected action ${body.action}`)
    }))
    await expect(uploadResumableWithProgress(file, () => undefined)).rejects.toThrow("Sign in again")
    expect(uploads).toHaveLength(1)
    const progress: number[] = []
    await expect(uploadResumableWithProgress(file, value => progress.push(value))).resolves.toEqual({ fileName: "stored-resumed.mp4" })
    expect(starts).toBe(1)
    expect(uploads).toHaveLength(3)
    expect(uploads.map(upload => upload.headers["X-Bz-Part-Number"])).toEqual(["1", "2", "3"])
    expect(progress.at(-1)).toBe(100)
  })

  test("recovers a lost finish response without uploading another part", async () => {
    const { fileFingerprint, saveCheckpoint, getCheckpoint } = await import("./checkpoints")
    const { uploadResumableWithProgress } = await import("./client")
    const file = new File(["abc"], "already-finished.mp4", { lastModified: 2 })
    const fingerprint = await fileFingerprint(file)
    await saveCheckpoint({ fingerprint, sessionId: "finished", fileName: file.name, size: file.size, lastModified: 2, createdAt: 1 })
    const sent = installFakeXhr()
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ file: { fileName: "stored-finished.mp4" } })))
    await expect(uploadResumableWithProgress(file, () => undefined)).resolves.toEqual({ fileName: "stored-finished.mp4" })
    expect(sent).toHaveLength(0)
    expect(await getCheckpoint(fingerprint)).toBeUndefined()
  })

  test("refuses to skip a stored part that differs from the selected file", async () => {
    const { fileFingerprint, saveCheckpoint, removeCheckpoint } = await import("./checkpoints")
    const { uploadResumableWithProgress } = await import("./client")
    const file = new File(["abc"], "different-part.mp4", { lastModified: 3 })
    const fingerprint = await fileFingerprint(file)
    await saveCheckpoint({ fingerprint, sessionId: "different", fileName: file.name, size: file.size, lastModified: 3, createdAt: 1 })
    const sent = installFakeXhr()
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ mode: "large", sessionId: "different", partSize: 4,
      parts: [{ partNumber: 1, contentLength: 3, contentSha1: "a".repeat(40) }] })))
    await expect(uploadResumableWithProgress(file, () => undefined)).rejects.toThrow("differs from the original")
    expect(sent).toHaveLength(0)
    await removeCheckpoint(fingerprint)
  })
})
