import "server-only"

function requiredEnv(name: string) {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`)
  }
  return value
}

const MIN_SETUP_SECRET_LENGTH = 16

function requiredSetupSecret() {
  const value = requiredEnv("AUTH_SETUP_SECRET")
  if (value.length < MIN_SETUP_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SETUP_SECRET must be at least ${MIN_SETUP_SECRET_LENGTH} characters`
    )
  }
  return value
}

export function getAuthConfig() {
  const isProduction = process.env.NODE_ENV === "production"
  const rpID = process.env.WEBAUTHN_RP_ID?.trim() || (isProduction ? "" : "localhost")
  const origin =
    process.env.WEBAUTHN_ORIGIN?.trim() ||
    (isProduction ? "" : "http://localhost:3000")

  if (!rpID || !origin) {
    throw new Error("WebAuthn RP ID and origin must be configured")
  }

  const databaseUrl =
    process.env.TURSO_DATABASE_URL?.trim() ||
    (isProduction ? "" : "file:.data/auth.sqlite")

  if (!databaseUrl) {
    throw new Error("TURSO_DATABASE_URL is required in production")
  }

  if (process.env.VERCEL && databaseUrl.startsWith("file:")) {
    throw new Error("Vercel auth storage must use a hosted Turso database")
  }

  return {
    isProduction,
    rpID,
    rpName: process.env.WEBAUTHN_RP_NAME?.trim() || "Gallery backup",
    origins: origin.split(",").map((value) => value.trim()).filter(Boolean),
    setupSecret: requiredSetupSecret(),
    sessionSecret: requiredEnv("AUTH_SESSION_SECRET"),
    databaseUrl,
    databaseToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
    sessionCookie: isProduction ? "__Host-gallery_session" : "gallery_session",
    challengeCookie: isProduction ? "__Host-gallery_challenge" : "gallery_challenge",
    setupCookie: isProduction ? "__Host-gallery_setup" : "gallery_setup",
    idleTimeoutMs: 1000 * 60 * 60 * 24 * 2,
    absoluteTimeoutMs: 1000 * 60 * 60 * 24 * 7,
  }
}

export function cookieOptions(maxAgeSeconds: number) {
  const { isProduction } = getAuthConfig()
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  }
}
