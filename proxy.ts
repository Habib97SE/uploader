import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

const SESSION_COOKIES = ["__Host-gallery_session", "gallery_session"]

function hasSessionCookie(request: NextRequest) {
  return SESSION_COOKIES.some((name) => request.cookies.has(name))
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isAuthApi = pathname.startsWith("/api/auth/")
  const isLogin = pathname === "/login"
  const signedIn = hasSessionCookie(request)

  if (isAuthApi || isLogin) {
    return NextResponse.next()
  }

  if (!signedIn) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 })
    }

    const loginUrl = new URL("/login", request.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
