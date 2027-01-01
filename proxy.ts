import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { isAuthBypassEnabled } from "@/features/auth/auth-bypass"
import {
  API_CONTENT_SECURITY_POLICY,
  pageContentSecurityPolicy,
} from "@/lib/csp"

const SESSION_COOKIES = ["__Host-gallery_session", "gallery_session"]

function hasSessionCookie(request: NextRequest) {
  return SESSION_COOKIES.some((name) => request.cookies.has(name))
}

function withPolicy(response: NextResponse, policy: string) {
  response.headers.set("Content-Security-Policy", policy)
  return response
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isApi = pathname.startsWith("/api/")
  const isPublicSharePage = /^\/s\/[^/]+$/.test(pathname)
  const isPublicShareMedia = /^\/api\/shares\/[^/]+\/media$/.test(pathname)
  const isPublicShareThumb = /^\/api\/shares\/[^/]+\/thumb$/.test(pathname)
  const isPublicShareUnlock = /^\/api\/shares\/[^/]+\/unlock$/.test(pathname)
  const isPublic =
    pathname.startsWith("/api/auth/") ||
    pathname === "/login" ||
    pathname === "/api/internal/maintenance" ||
    isPublicSharePage ||
    isPublicShareMedia ||
    isPublicShareThumb ||
    isPublicShareUnlock
  const signedIn = isAuthBypassEnabled() || hasSessionCookie(request)

  if (isApi) {
    return withPolicy(
      isPublic || signedIn
        ? NextResponse.next()
        : NextResponse.json({ error: "Sign in required" }, { status: 401 }),
      API_CONTENT_SECURITY_POLICY
    )
  }

  if (!isPublic && !signedIn) {
    return NextResponse.redirect(new URL("/login", request.url))
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
  const policy = pageContentSecurityPolicy(nonce)
  const headers = new Headers(request.headers)
  headers.set("Content-Security-Policy", policy)

  return withPolicy(NextResponse.next({ request: { headers } }), policy)
}

export const config = {
  // Only build output and top-level image files skip the proxy. Nested paths
  // such as /files/day/x.png must still pass the login gate.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|[^/]+\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
