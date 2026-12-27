/** @vitest-environment node */
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import { applyTestAuthEnv } from "@/test/auth-env"
import type { StoredFile } from "@/lib/storage/types"

vi.mock("next/cache", () => ({
  io: async () => undefined,
}))

const holiday: StoredFile = {
  fileId: "holiday-1",
  fileName: "2024-06-15/1-holiday.jpg",
  contentType: "image/jpeg",
  contentLength: 2048,
  uploadedAt: 1,
  takenAt: 1,
}

const listFiles = vi.fn()

vi.mock("@/features/files/server", () => ({
  listFiles: (...args: unknown[]) => listFiles(...args),
}))

let tempDir = ""

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "uploader-shares-"))
  applyTestAuthEnv({
    TURSO_DATABASE_URL: `file:${path.join(tempDir, "auth.sqlite")}`,
  })
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

beforeEach(async () => {
  listFiles.mockReset()
  listFiles.mockResolvedValue([holiday])
  const { getDb } = await import("@/lib/db")
  const db = await getDb()
  await db.batch(
    [
      "DELETE FROM file_share_accesses",
      "DELETE FROM share_pin_attempts",
      "DELETE FROM file_shares",
      "DELETE FROM collection_shares",
      "DELETE FROM collection_items",
      "DELETE FROM collections",
    ],
    "write"
  )
})

describe("share store", () => {
  test("creates a hashed token and resolves it until expiry", async () => {
    const { createShare, listSharesForFile } = await import(
      "@/features/shares/server/shares"
    )
    const { resolvePublicShare } = await import(
      "@/features/shares/server/public"
    )
    const { getDb } = await import("@/lib/db")

    const created = await createShare({
      fileName: holiday.fileName,
      preset: "7d",
    })
    const token = created.path.slice("/s/".length)

    expect(created.path).toMatch(/^\/s\/[A-Za-z0-9_-]{43}$/)
    await expect(resolvePublicShare(token)).resolves.toMatchObject({
      fileName: holiday.fileName,
      contentType: "image/jpeg",
    })
    await expect(listSharesForFile(holiday.fileName)).resolves.toHaveLength(1)

    const db = await getDb()
    const stored = await db.execute("SELECT token_hash FROM file_shares")
    expect(stored.rows[0]?.token_hash).not.toBe(token)
  })

  test("hides expired and revoked links", async () => {
    const { createShare, revokeShare } = await import(
      "@/features/shares/server/shares"
    )
    const { resolvePublicShare } = await import(
      "@/features/shares/server/public"
    )
    const { getDb } = await import("@/lib/db")

    const created = await createShare({
      fileName: holiday.fileName,
      preset: "never",
    })
    const token = created.path.slice("/s/".length)

    await revokeShare(created.id)
    await expect(resolvePublicShare(token)).resolves.toBeNull()

    const another = await createShare({
      fileName: holiday.fileName,
      preset: "1d",
    })
    const db = await getDb()
    await db.execute({
      sql: "UPDATE file_shares SET expires_at = ? WHERE id = ?",
      args: [Date.now() - 1, another.id],
    })
    await expect(
      resolvePublicShare(another.path.slice("/s/".length))
    ).resolves.toBeNull()
  })

  test("rejects a missing gallery file and an unsafe name", async () => {
    const { createShare } = await import("@/features/shares/server/shares")

    await expect(
      createShare({ fileName: "../secret.jpg", preset: "1d" })
    ).rejects.toMatchObject({ message: "Missing file name" })

    listFiles.mockResolvedValue([])
    await expect(
      createShare({ fileName: holiday.fileName, preset: "1d" })
    ).rejects.toMatchObject({
      message: "That file is not in the gallery",
      status: 404,
    })
  })

  test("stores a PIN hash and keeps the file locked until unlock", async () => {
    const { createShare, listSharesForFile } = await import(
      "@/features/shares/server/shares"
    )
    const { resolvePublicShare, unlockPublicShare } = await import(
      "@/features/shares/server/public"
    )
    const { getDb } = await import("@/lib/db")

    await expect(
      createShare({ fileName: holiday.fileName, preset: "1d", pin: "12" })
    ).rejects.toMatchObject({ message: "PIN must be 4 to 8 digits" })

    const created = await createShare({
      fileName: holiday.fileName,
      preset: "7d",
      pin: "2468",
    })
    const token = created.path.slice("/s/".length)

    expect(created.pinRequired).toBe(true)
    await expect(resolvePublicShare(token)).resolves.toBeNull()
    await expect(listSharesForFile(holiday.fileName)).resolves.toMatchObject([
      { id: created.id, pinRequired: true, openCount: 0 },
    ])

    const db = await getDb()
    const stored = await db.execute("SELECT pin_hash FROM file_shares")
    expect(stored.rows[0]?.pin_hash).not.toBe("2468")

    const { createShareUnlockChallenge } = await import(
      "@/features/shares/server/bot"
    )
    const challenge = createShareUnlockChallenge(created.id, Date.now() - 1000)

    await expect(
      unlockPublicShare({
        token,
        pin: "0000",
        challenge,
        website: "",
        ip: "203.0.113.10",
        userAgent: "iPhone",
      })
    ).rejects.toMatchObject({ message: "That PIN is not correct" })

    await expect(
      unlockPublicShare({
        token,
        pin: "2468",
        challenge: "not-a-challenge",
        website: "",
        ip: "203.0.113.10",
        userAgent: "iPhone",
      })
    ).rejects.toMatchObject({ message: "Could not verify that request" })

    await expect(
      unlockPublicShare({
        token,
        pin: "2468",
        challenge,
        website: "https://spam.example",
        ip: "203.0.113.10",
        userAgent: "iPhone",
      })
    ).rejects.toMatchObject({ message: "Could not verify that request" })

    const unlocked = await unlockPublicShare({
      token,
      pin: "2468",
      challenge,
      website: "",
      ip: "203.0.113.10",
      userAgent: "iPhone",
    })
    const cookieValue = unlocked.cookie.split(";")[0]?.split("=")[1]
    await expect(resolvePublicShare(token, cookieValue)).resolves.toMatchObject({
      fileName: holiday.fileName,
    })
  })

  test("limits PIN retries to five per IP per hour", async () => {
    const { createShare } = await import("@/features/shares/server/shares")
    const { unlockPublicShare } = await import(
      "@/features/shares/server/public"
    )
    const { createShareUnlockChallenge } = await import(
      "@/features/shares/server/bot"
    )

    const created = await createShare({
      fileName: holiday.fileName,
      preset: "7d",
      pin: "2468",
    })
    const token = created.path.slice("/s/".length)
    const challenge = createShareUnlockChallenge(created.id, Date.now() - 1000)

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        unlockPublicShare({
          token,
          pin: "0000",
          challenge,
          website: "",
          ip: "198.51.100.20",
          userAgent: "bot",
        })
      ).rejects.toMatchObject({ message: "That PIN is not correct" })
    }

    await expect(
      unlockPublicShare({
        token,
        pin: "2468",
        challenge,
        website: "",
        ip: "198.51.100.20",
        userAgent: "bot",
      })
    ).rejects.toMatchObject({
      message: "Too many PIN attempts. Try again later.",
      status: 429,
    })

    await expect(
      unlockPublicShare({
        token,
        pin: "2468",
        challenge,
        website: "",
        ip: "198.51.100.21",
        userAgent: "visitor",
      })
    ).resolves.toMatchObject({ cookie: expect.stringContaining("gallery_share_") })

    const other = await createShare({
      fileName: holiday.fileName,
      preset: "7d",
      pin: "1357",
    })
    await expect(
      unlockPublicShare({
        token: other.path.slice("/s/".length),
        pin: "1357",
        challenge: createShareUnlockChallenge(other.id, Date.now() - 1000),
        website: "",
        ip: "198.51.100.20",
        userAgent: "visitor",
      })
    ).resolves.toMatchObject({ cookie: expect.stringContaining("gallery_share_") })
  })

  test("records a successful open and lists it for the owner", async () => {
    const { createShare, listSharesForFile } = await import(
      "@/features/shares/server/shares"
    )
    const { recordShareAccess } = await import("@/features/shares/server/access")

    const created = await createShare({
      fileName: holiday.fileName,
      preset: "7d",
    })

    await recordShareAccess({
      shareId: created.id,
      ip: "203.0.113.10",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    })
    await recordShareAccess({
      shareId: created.id,
      ip: "203.0.113.10",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    })

    await expect(listSharesForFile(holiday.fileName)).resolves.toMatchObject([
      {
        id: created.id,
        openCount: 1,
        accesses: [
          {
            ip: "203.0.113.10",
            device: "Mac",
          },
        ],
      },
    ])
  })
})
