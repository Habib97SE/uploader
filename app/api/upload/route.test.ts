/** @vitest-environment node */
import { describe, expect, test } from "vitest"

import { POST } from "@/app/api/upload/route"

describe("POST /api/upload", () => {
  test("tells clients that uploads now go directly to storage", async () => {
    const response = await POST()

    expect(response.status).toBe(410)
    await expect(response.json()).resolves.toEqual({
      error: "Uploads now go directly to storage",
    })
  })
})
