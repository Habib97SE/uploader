import "server-only"

import { getAuthConfig } from "@/features/auth/server/config"
import { AuthError } from "@/features/auth/server/errors"

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

export function authErrorResponse(
  error: unknown,
  fallback: string,
  defaultStatus = 400
) {
  if (error instanceof AuthError) {
    return Response.json(
      { error: error.message, ...(error.code ? { code: error.code } : {}) },
      { status: error.status ?? defaultStatus }
    )
  }

  console.error(fallback, error)
  return jsonError(fallback, defaultStatus)
}

export function getRequestIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown"
  }
  return request.headers.get("x-real-ip")?.trim() || "local"
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin) return

  const allowed = getAuthConfig().origins
  if (!allowed.includes(origin)) {
    throw new AuthError("Invalid origin")
  }
}

export function deviceNameFromUserAgent(userAgent: string | null) {
  const value = userAgent || ""
  if (/iPhone/i.test(value)) return "iPhone"
  if (/iPad/i.test(value)) return "iPad"
  if (/Android/i.test(value)) return "Android"
  if (/Mac OS X|Macintosh/i.test(value)) return "Mac"
  if (/Windows/i.test(value)) return "Windows"
  return "This device"
}
