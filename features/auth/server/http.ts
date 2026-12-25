import "server-only"

import { getAuthConfig } from "@/features/auth/server/config"

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

export function authErrorResponse(
  error: unknown,
  fallback: string,
  defaultStatus = 400
) {
  const message = error instanceof Error ? error.message : fallback
  if (message.includes("Too many")) {
    return jsonError(message, 429)
  }
  if (message === "Sign in required") {
    return jsonError(message, 401)
  }
  return jsonError(message, defaultStatus)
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
    throw new Error("Invalid origin")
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
