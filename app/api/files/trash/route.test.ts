/** @vitest-environment node */
import { beforeEach, describe, expect, test, vi } from "vitest"
import { applyTestAuthEnv } from "@/test/auth-env"

const session = vi.fn()
const restore = vi.fn()
const list = vi.fn()
vi.mock("@/features/auth/server/dal", () => ({ requireApiSession: () => session() }))
vi.mock("@/features/trash/server/trash", () => ({ listTrash: () => list(), restoreTrash: (name: unknown) => restore(name) }))
beforeEach(() => {
  applyTestAuthEnv()
  session.mockReset().mockResolvedValue(null)
  restore.mockReset().mockResolvedValue({ restored: 1 })
  list.mockReset().mockResolvedValue([])
})
function request(origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/files/trash", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ fileName: "2024-06-15/1-holiday.jpg" }) })
}
describe("owner trash API", () => {
  test("requires a session to list or restore", async () => {
    const { GET, POST } = await import("./route")
    session.mockResolvedValue(Response.json({ error: "Sign in required" }, { status: 401 }))
    expect((await GET()).status).toBe(401)
    expect((await POST(request())).status).toBe(401)
    expect(restore).not.toHaveBeenCalled()
    expect(list).not.toHaveBeenCalled()
  })
  test("checks origin before restore and prevents caching the trash listing", async () => {
    const { GET, POST } = await import("./route")
    expect((await POST(request("https://evil.example"))).status).toBe(403)
    expect(restore).not.toHaveBeenCalled()
    const response = await GET()
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect((await POST(request())).status).toBe(200)
    expect(restore).toHaveBeenCalledWith("2024-06-15/1-holiday.jpg")
  })
})
