/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import {
  applyTestAuthEnv,
  restoreEnv,
  snapshotEnv,
} from "@/test/auth-env"
import { AuthError } from "@/features/auth/server/errors"
import {
  assertSameOrigin,
  authErrorResponse,
  deviceNameFromUserAgent,
  getRequestIp,
  jsonError,
} from "@/features/auth/server/http"

const originalEnv = snapshotEnv()

beforeEach(() => {
  applyTestAuthEnv()
})

afterEach(() => {
  restoreEnv(originalEnv)
})

describe("jsonError", () => {
  test("returns a JSON error payload with the given status", async () => {
    const response = jsonError("Sign in required", 401)

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
  })
})

describe("authErrorResponse", () => {
  test("uses the status and code carried by the error", async () => {
    const locked = authErrorResponse(
      new AuthError("Too many sign-in attempts. Try again later.", {
        status: 429,
      }),
      "Could not sign in"
    )
    expect(locked.status).toBe(429)

    const unsigned = authErrorResponse(
      new AuthError("Sign in required", {
        status: 401,
        details: { code: "example" },
      }),
      "Could not start passkey setup"
    )
    expect(unsigned.status).toBe(401)
    await expect(unsigned.json()).resolves.toEqual({
      error: "Sign in required",
      code: "example",
    })
  })

  test("hides and logs the message of an unexpected error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const error = new Error("libsql://secret-host.turso.io refused")

    const response = authErrorResponse(error, "Could not sign in", 401)

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({
      error: "Could not sign in",
    })
    expect(log).toHaveBeenCalledWith("Could not sign in", error)
    log.mockRestore()
  })

  test("uses the route fallback and default status for other failures", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const response = authErrorResponse("nope", "Could not start sign-in", 400)
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: "Could not start sign-in",
    })

    const unauthorized = authErrorResponse(
      new AuthError("Could not verify that passkey"),
      "Could not sign in",
      401
    )
    expect(unauthorized.status).toBe(401)
    log.mockRestore()
  })
})

describe("getRequestIp", () => {
  test("uses the first x-forwarded-for hop", () => {
    const request = new Request("http://localhost:3000/api/auth/login", {
      headers: { "x-forwarded-for": " 203.0.113.10, 10.0.0.1 " },
    })

    expect(getRequestIp(request)).toBe("203.0.113.10")
  })

  test("falls back to unknown when x-forwarded-for is empty", () => {
    const request = new Request("http://localhost:3000/api/auth/login", {
      headers: { "x-forwarded-for": "  , 10.0.0.1" },
    })

    expect(getRequestIp(request)).toBe("unknown")
  })

  test("uses x-real-ip when forwarded-for is absent", () => {
    const request = new Request("http://localhost:3000/api/auth/login", {
      headers: { "x-real-ip": " 198.51.100.20 " },
    })

    expect(getRequestIp(request)).toBe("198.51.100.20")
  })

  test("returns local when no proxy headers are present", () => {
    const request = new Request("http://localhost:3000/api/auth/login")
    expect(getRequestIp(request)).toBe("local")
  })
})

describe("assertSameOrigin", () => {
  test("rejects requests with no Origin header", () => {
    const request = new Request("http://localhost:3000/api/upload/authorize", {
      method: "POST",
    })

    expect(() => assertSameOrigin(request)).toThrow("Invalid origin")
  })

  test("allows a configured origin", () => {
    const request = new Request("http://localhost:3000/api/upload/authorize", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    })

    expect(() => assertSameOrigin(request)).not.toThrow()
  })

  test("allows any origin from a comma-separated list", () => {
    applyTestAuthEnv({
      WEBAUTHN_ORIGIN: "https://drive.example, http://localhost:3000",
    })
    const request = new Request("http://localhost:3000/api/upload/authorize", {
      method: "POST",
      headers: { origin: "https://drive.example" },
    })

    expect(() => assertSameOrigin(request)).not.toThrow()
  })

  test("rejects a foreign origin", () => {
    const request = new Request("http://localhost:3000/api/upload/authorize", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    })

    expect(() => assertSameOrigin(request)).toThrow("Invalid origin")
  })
})

describe("deviceNameFromUserAgent", () => {
  test("detects common device families", () => {
    expect(
      deviceNameFromUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"
      )
    ).toBe("iPhone")
    expect(
      deviceNameFromUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)")
    ).toBe("iPad")
    expect(deviceNameFromUserAgent("Mozilla/5.0 (Linux; Android 14)")).toBe(
      "Android"
    )
    expect(
      deviceNameFromUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")
    ).toBe("Mac")
    expect(deviceNameFromUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(
      "Windows"
    )
  })

  test("prefers iPhone over the Mac OS X token in iOS user agents", () => {
    expect(
      deviceNameFromUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"
      )
    ).toBe("iPhone")
  })

  test("falls back when the user agent is missing or unknown", () => {
    expect(deviceNameFromUserAgent(null)).toBe("This device")
    expect(deviceNameFromUserAgent("CustomClient/1.0")).toBe("This device")
  })
})
