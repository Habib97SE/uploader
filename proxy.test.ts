/** @vitest-environment node */
import { describe, expect, test } from "vitest"
import { NextRequest } from "next/server"

import { config, proxy } from "@/proxy"

function requestFor(path: string, cookie?: string) {
  const headers = cookie ? { cookie } : undefined
  return new NextRequest(`http://localhost:3000${path}`, { headers })
}

describe("proxy", () => {
  test("lets signed-out visitors open the login page and auth APIs", () => {
    expect(proxy(requestFor("/login")).status).toBe(200)
    expect(proxy(requestFor("/api/auth/status")).status).toBe(200)
    expect(proxy(requestFor("/api/auth/login/options")).status).toBe(200)
  })

  test("redirects unauthenticated page requests to login", () => {
    const response = proxy(requestFor("/files"))

    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("http://localhost:3000/login")
  })

  test("returns 401 for unauthenticated API requests", async () => {
    const response = proxy(requestFor("/api/upload/authorize"))

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
  })

  test("treats a development session cookie as signed in", () => {
    const response = proxy(requestFor("/files", "gallery_session=abc"))
    expect(response.status).toBe(200)
  })

  test("treats a production host cookie as signed in", () => {
    const response = proxy(
      requestFor("/api/files/preview", "__Host-gallery_session=abc")
    )
    expect(response.status).toBe(200)
  })

  test("still requires a cookie even if other cookies are present", async () => {
    const response = proxy(requestFor("/api/upload/complete", "theme=dark"))

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
  })

  test("keeps static asset paths out of the matcher", () => {
    expect(config.matcher[0]).toContain("_next/static")
    expect(config.matcher[0]).toContain("favicon.ico")
  })
})
