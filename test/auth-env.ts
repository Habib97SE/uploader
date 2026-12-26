const AUTH_ENV_KEYS = [
  "NODE_ENV",
  "AUTH_SETUP_SECRET",
  "AUTH_SESSION_SECRET",
  "WEBAUTHN_RP_ID",
  "WEBAUTHN_RP_NAME",
  "WEBAUTHN_ORIGIN",
  "TURSO_DATABASE_URL",
  "TURSO_AUTH_TOKEN",
  "VERCEL",
  "E2E_AUTH_BYPASS",
  "AUTH_REQUIRED",
] as const

export function snapshotEnv() {
  return Object.fromEntries(
    AUTH_ENV_KEYS.map((key) => [key, process.env[key]])
  ) as Record<(typeof AUTH_ENV_KEYS)[number], string | undefined>
}

function setEnv(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key]
  else (process.env as Record<string, string | undefined>)[key] = value
}

export function restoreEnv(
  snapshot: Record<(typeof AUTH_ENV_KEYS)[number], string | undefined>
) {
  for (const key of AUTH_ENV_KEYS) {
    setEnv(key, snapshot[key])
  }
}

export function applyTestAuthEnv(
  overrides: Partial<Record<(typeof AUTH_ENV_KEYS)[number], string | undefined>> = {}
) {
  setEnv("AUTH_SETUP_SECRET", "test-setup-secret")
  setEnv("AUTH_SESSION_SECRET", "test-session-secret")
  setEnv("WEBAUTHN_RP_ID", "localhost")
  setEnv("WEBAUTHN_RP_NAME", "Gallery backup")
  setEnv("WEBAUTHN_ORIGIN", "http://localhost:3000")
  setEnv("TURSO_DATABASE_URL", "file:.data/test-auth.sqlite")
  setEnv("TURSO_AUTH_TOKEN", undefined)
  setEnv("VERCEL", undefined)
  setEnv("E2E_AUTH_BYPASS", undefined)
  setEnv("AUTH_REQUIRED", undefined)

  for (const [key, value] of Object.entries(overrides)) {
    setEnv(key, value)
  }
}
