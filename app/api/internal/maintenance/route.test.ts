/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const purge = vi.fn()
const expire = vi.fn()
vi.mock("@/features/trash/server/trash", () => ({ purgeExpiredTrash: () => purge() }))
vi.mock("@/features/upload/server/resumable", () => ({ expireUploadSessions: () => expire() }))
const originalSecret = process.env.CRON_SECRET
beforeEach(() => {
  process.env.CRON_SECRET = "maintenance-test-secret-with-32-characters"
  purge.mockReset().mockResolvedValue({ purged: 1, failed: 0 })
  expire.mockReset().mockResolvedValue({ expired: 1, failed: 0 })
})
afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET
  else process.env.CRON_SECRET = originalSecret
})
async function request(secret?: string) {
  const { GET } = await import("./route")
  return GET(new Request("http://localhost/api/internal/maintenance", { headers: secret ? { authorization: `Bearer ${secret}` } : {} }))
}

describe("maintenance authentication and failures", () => {
  test("rejects missing/wrong tokens before executing any work", async () => {
    expect((await request()).status).toBe(401)
    expect((await request("wrong")).status).toBe(401)
    expect(purge).not.toHaveBeenCalled()
    expect(expire).not.toHaveBeenCalled()
    delete process.env.CRON_SECRET
    expect((await request()).status).toBe(503)
  })
  test("reports success and exposes failed batches through a retryable status", async () => {
    expect((await request(process.env.CRON_SECRET)).status).toBe(200)
    purge.mockResolvedValue({ purged: 0, failed: 1 })
    const response = await request(process.env.CRON_SECRET)
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ trash: { failed: 1 } })
    purge.mockRejectedValueOnce(new Error("provider error with sensitive details"))
    const failed = await request(process.env.CRON_SECRET)
    expect(failed.status).toBe(503)
    expect(await failed.text()).not.toContain("sensitive")
  })
})
