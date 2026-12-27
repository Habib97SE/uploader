/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { NextRequest } from "next/server"

import { config, proxy } from "@/proxy"

const originalBypass = process.env.E2E_AUTH_BYPASS
const originalNodeEnv = process.env.NODE_ENV
const originalVercel = process.env.VERCEL
const originalAuthRequired = process.env.AUTH_REQUIRED

function setEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete (process.env as Record<string, string | undefined>)[key]
    return
  }
  ;(process.env as Record<string, string | undefined>)[key] = value
}

beforeEach(() => {
  setEnv("E2E_AUTH_BYPASS", undefined)
  setEnv("AUTH_REQUIRED", undefined)
  setEnv("VERCEL", undefined)
  setEnv("NODE_ENV", "test")
})

afterEach(() => {
  setEnv("E2E_AUTH_BYPASS", originalBypass)
  setEnv("AUTH_REQUIRED", originalAuthRequired)
  setEnv("NODE_ENV", originalNodeEnv)
  setEnv("VERCEL", originalVercel)
})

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

  test("lets signed-out visitors open a share page and shared media", () => {
    expect(
      proxy(requestFor("/s/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG")).status
    ).toBe(200)
    expect(
      proxy(
        requestFor(
          "/api/shares/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG/media"
        )
      ).status
    ).toBe(200)
    expect(
      proxy(
        requestFor(
          "/api/shares/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG/unlock"
        )
      ).status
    ).toBe(200)
    expect(
      proxy(
        requestFor(
          "/api/shares/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG/thumb?fileName=2024-06-15%2F1-holiday.jpg"
        )
      ).status
    ).toBe(200)
  })

  test("still requires a session to create share links", async () => {
    const response = proxy(requestFor("/api/shares"))
    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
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

  test("sends image-like nested paths through the login gate", () => {
    const pattern = new RegExp(`^${config.matcher[0]}$`)

    expect(pattern.test("/files/day/x.png")).toBe(true)
    expect(pattern.test("/api/files/preview")).toBe(true)
    expect(pattern.test("/api/files/thumb")).toBe(true)
    expect(pattern.test("/next.svg")).toBe(false)
    expect(pattern.test("/_next/static/chunks/main.js")).toBe(false)
  })

  test("gives every page a fresh script nonce", () => {
    setEnv("NODE_ENV", "production")
    const policies = [1, 2].map(
      () =>
        proxy(requestFor("/login")).headers.get("content-security-policy") ?? ""
    )
    const scriptSources = policies.map(
      (policy) => policy.split("; ").find((part) => part.startsWith("script-src"))!
    )

    expect(scriptSources[0]).toMatch(/'nonce-[\w+/=]+'/)
    expect(scriptSources[0]).not.toContain("unsafe-")
    expect(scriptSources[0]).not.toBe(scriptSources[1])
  })

  test("never allows script in API responses", () => {
    const policy = proxy(
      requestFor("/api/files/preview", "gallery_session=abc")
    ).headers.get("content-security-policy")

    expect(policy).toContain("default-src 'none'")
    expect(policy).not.toContain("script-src")
  })

  test("lets local development through without a session cookie", () => {
    setEnv("NODE_ENV", "development")

    expect(proxy(requestFor("/files")).status).toBe(200)
    expect(proxy(requestFor("/api/upload/authorize")).status).toBe(200)
  })

  test("lets E2E runs through without a session cookie", () => {
    setEnv("E2E_AUTH_BYPASS", "1")
    setEnv("NODE_ENV", "test")

    expect(proxy(requestFor("/files")).status).toBe(200)
    expect(proxy(requestFor("/api/upload/authorize")).status).toBe(200)
  })

  test("keeps the login gate in development when AUTH_REQUIRED is set", () => {
    setEnv("NODE_ENV", "development")
    setEnv("AUTH_REQUIRED", "1")

    const response = proxy(requestFor("/files"))
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("http://localhost:3000/login")
  })

  test("keeps the login gate when the E2E flag is set in production", () => {
    setEnv("E2E_AUTH_BYPASS", "1")
    setEnv("NODE_ENV", "production")

    const response = proxy(requestFor("/files"))
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("http://localhost:3000/login")
  })
})
