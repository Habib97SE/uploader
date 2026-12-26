import "server-only"

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server"
import type {
  AuthenticationResponseJSON,
  AuthenticatorTransport,
  RegistrationResponseJSON,
} from "@simplewebauthn/server"
import { cookies } from "next/headers"

import { cookieOptions, getAuthConfig } from "@/features/auth/server/config"
import {
  createRecoveryCode,
  hashSecret,
  normalizeRecoveryCode,
  randomId,
  secretsMatch,
  sha256,
  verifySecret,
} from "@/features/auth/server/crypto"
import { getAuthDb, getOwnerUserId } from "@/features/auth/server/db"
import {
  AuthError,
  CONFIRMATION_REQUIRED,
} from "@/features/auth/server/errors"
import { deviceNameFromUserAgent } from "@/features/auth/server/http"
import {
  countPasskeys,
  createSession,
  destroyOtherSessions,
  requireActiveSession,
} from "@/features/auth/server/session"

const SETUP_TTL_SECONDS = 600

// What a challenge may be used for. Everything after sign-in is tied to one
// session, so a challenge cannot be started in one session and used in another.
const SIGN_IN = "authentication"
const FIRST_REGISTRATION = "registration:first"
const confirmedRegistration = (session: string) =>
  `registration:confirmed:${session}`
const recoveryRegistration = (session: string) =>
  `registration:recovery:${session}`
const recoveryGrant = (session: string) => `recovery-grant:${session}`
const confirmation = (action: string, session: string) =>
  `confirm:${action}:${session}`

const RECOVERY_GRANT_MS = 1000 * 60 * 10

function parseTransports(value: unknown): AuthenticatorTransport[] | undefined {
  if (typeof value !== "string" || !value) return undefined
  try {
    const parsed = JSON.parse(value) as AuthenticatorTransport[]
    return Array.isArray(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

async function saveChallenge(kind: string, challenge: string) {
  const config = getAuthConfig()
  const db = await getAuthDb()
  const id = randomId(16)
  const expiresAt = Date.now() + 1000 * 60 * 5

  const cookieStore = await cookies()
  const previousId = cookieStore.get(config.challengeCookie)?.value

  await db.execute({
    sql: "DELETE FROM challenges WHERE expires_at < ?",
    args: [Date.now()],
  })
  if (previousId) {
    await db.execute({
      sql: "DELETE FROM challenges WHERE id = ?",
      args: [previousId],
    })
  }
  await db.execute({
    sql: "INSERT INTO challenges (id, kind, challenge, expires_at) VALUES (?, ?, ?, ?)",
    args: [id, kind, challenge, expiresAt],
  })

  cookieStore.set(config.challengeCookie, id, cookieOptions(300))
}

async function takeChallenge(...kinds: string[]) {
  const config = getAuthConfig()
  const cookieStore = await cookies()
  const id = cookieStore.get(config.challengeCookie)?.value
  cookieStore.set(config.challengeCookie, "", cookieOptions(0))
  if (!id) return null

  const db = await getAuthDb()
  // One statement, so two simultaneous requests cannot both take a challenge.
  const result = await db.execute({
    sql: `DELETE FROM challenges WHERE id = ? AND kind IN (${kinds.map(() => "?").join(", ")})
      RETURNING kind, challenge, expires_at`,
    args: [id, ...kinds],
  })

  const row = result.rows[0]
  if (!row || Number(row.expires_at) < Date.now()) return null
  return { kind: String(row.kind), challenge: String(row.challenge) }
}

export async function hasSetupAccess() {
  const config = getAuthConfig()
  const cookieStore = await cookies()
  const token = cookieStore.get(config.setupCookie)?.value
  if (!token) return false

  const db = await getAuthDb()
  const result = await db.execute({
    sql: "SELECT 1 FROM challenges WHERE id = ? AND kind = 'setup' AND expires_at > ?",
    args: [sha256(token), Date.now()],
  })
  return result.rows.length > 0
}

export async function grantSetupAccess(secret: string) {
  const config = getAuthConfig()
  if (!secretsMatch(secret, config.setupSecret)) {
    return false
  }

  // The cookie holds a random token; only its hash is stored. A cookie value
  // the server did not issue never matches a row.
  const token = randomId(32)
  const db = await getAuthDb()
  await db.execute({
    sql: "INSERT INTO challenges (id, kind, challenge, expires_at) VALUES (?, 'setup', '', ?)",
    args: [sha256(token), Date.now() + SETUP_TTL_SECONDS * 1000],
  })

  const cookieStore = await cookies()
  cookieStore.set(config.setupCookie, token, cookieOptions(SETUP_TTL_SECONDS))
  return true
}

export async function clearSetupAccess() {
  const config = getAuthConfig()
  const db = await getAuthDb()
  await db.execute("DELETE FROM challenges WHERE kind = 'setup'")
  const cookieStore = await cookies()
  cookieStore.set(config.setupCookie, "", cookieOptions(0))
}

async function assertSetupAccess() {
  if (!(await hasSetupAccess())) {
    throw new AuthError("Setup is locked")
  }
}

async function listPasskeys() {
  const db = await getAuthDb()
  const result = await db.execute(
    "SELECT id, public_key, counter, transports, name, created_at, last_used_at FROM passkeys ORDER BY created_at DESC"
  )

  return result.rows.map((row) => ({
    id: String(row.id),
    publicKey: String(row.public_key),
    counter: Number(row.counter),
    transports: parseTransports(row.transports),
    name: String(row.name),
    createdAt: Number(row.created_at),
    lastUsedAt: row.last_used_at == null ? null : Number(row.last_used_at),
  }))
}

export async function listPublicPasskeys() {
  const passkeys = await listPasskeys()
  return passkeys.map((passkey) => ({
    id: passkey.id,
    name: passkey.name,
    createdAt: passkey.createdAt,
    lastUsedAt: passkey.lastUsedAt,
  }))
}

async function hasRecoveryGrant(session: string) {
  const db = await getAuthDb()
  const result = await db.execute({
    sql: "SELECT 1 FROM challenges WHERE kind = ? AND expires_at > ?",
    args: [recoveryGrant(session), Date.now()],
  })
  return result.rows.length > 0
}

/** Decides whether a passkey may be added, and on what grounds. */
async function authorizeRegistration(confirmed?: AuthenticationResponseJSON) {
  if ((await countPasskeys()) === 0) {
    await assertSetupAccess()
    return FIRST_REGISTRATION
  }

  const { idHash } = await requireActiveSession()
  // After a recovery sign-in the owner may have no passkey left to confirm with.
  if (await hasRecoveryGrant(idHash)) return recoveryRegistration(idHash)

  await requireConfirmation("add-passkey", confirmed)
  return confirmedRegistration(idHash)
}

export async function createRegistrationOptions(
  confirmed?: AuthenticationResponseJSON
) {
  const config = getAuthConfig()
  const kind = await authorizeRegistration(confirmed)

  const ownerUserId = await getOwnerUserId()
  const existing = await listPasskeys()
  const options = await generateRegistrationOptions({
    rpName: config.rpName,
    rpID: config.rpID,
    userName: "owner",
    userDisplayName: "Gallery owner",
    userID: new TextEncoder().encode(ownerUserId),
    attestationType: "none",
    excludeCredentials: existing.map((passkey) => ({
      id: passkey.id,
      transports: passkey.transports,
    })),
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
  })

  await saveChallenge(kind, options.challenge)
  return options
}

export async function verifyRegistration(
  response: RegistrationResponseJSON,
  userAgent: string | null
) {
  const config = getAuthConfig()
  const isFirst = (await countPasskeys()) === 0
  let session = ""
  if (isFirst) {
    await assertSetupAccess()
  } else {
    session = (await requireActiveSession()).idHash
  }

  const taken = isFirst
    ? await takeChallenge(FIRST_REGISTRATION)
    : await takeChallenge(
        confirmedRegistration(session),
        recoveryRegistration(session)
      )
  if (!taken) {
    throw new AuthError("Registration expired. Try again.")
  }

  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: taken.challenge,
    expectedOrigin: config.origins,
    expectedRPID: config.rpID,
    requireUserVerification: true,
  })

  if (!verification.verified || !verification.registrationInfo) {
    throw new AuthError("Could not verify that passkey")
  }

  const { credential, credentialDeviceType, credentialBackedUp } =
    verification.registrationInfo
  const db = await getAuthDb()

  // A recovery sign-in allows exactly one passkey to be added.
  if (taken.kind === recoveryRegistration(session)) {
    const grant = await db.execute({
      sql: "DELETE FROM challenges WHERE kind = ? AND expires_at > ?",
      args: [recoveryGrant(session), Date.now()],
    })
    if (grant.rowsAffected !== 1) {
      throw new AuthError("Registration expired. Try again.")
    }
  }

  // The WHERE clause stops two simultaneous setups from both claiming the gallery.
  const inserted = await db.execute({
    sql: `INSERT INTO passkeys
      (id, public_key, counter, transports, device_type, backed_up, name, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?
      ${isFirst ? "WHERE NOT EXISTS (SELECT 1 FROM passkeys)" : ""}`,
    args: [
      credential.id,
      Buffer.from(credential.publicKey).toString("base64url"),
      credential.counter,
      JSON.stringify(credential.transports ?? response.response.transports ?? []),
      credentialDeviceType,
      credentialBackedUp ? 1 : 0,
      deviceNameFromUserAgent(userAgent),
      Date.now(),
    ],
  })
  if (inserted.rowsAffected !== 1) {
    throw new AuthError("This gallery is already set up")
  }

  let recoveryCodes: string[] | undefined
  if (isFirst) {
    recoveryCodes = await replaceRecoveryCodes()
    await clearSetupAccess()
    await createSession(userAgent)
  }

  return { recoveryCodes }
}

/**
 * Removes a passkey and signs out every other device, because a session on a
 * lost device would otherwise outlive its passkey. The last passkey stays:
 * an empty table would reopen first-time setup.
 */
export async function removePasskey(
  id: string,
  confirmed?: AuthenticationResponseJSON
) {
  const db = await getAuthDb()
  await requireActiveSession()

  // Checked before asking for a passkey, so the owner is not prompted in vain.
  const passkeys = await listPasskeys()
  if (!passkeys.some((passkey) => passkey.id === id)) {
    throw new AuthError("Unknown passkey", { status: 404 })
  }
  const isLast = new AuthError(
    "Add another passkey before removing the last one",
    { status: 409 }
  )
  if (passkeys.length === 1) throw isLast

  const session = await requireConfirmation(`remove-passkey:${id}`, confirmed)
  const removed = await db.execute({
    sql: "DELETE FROM passkeys WHERE id = ? AND (SELECT COUNT(*) FROM passkeys) > 1",
    args: [id],
  })
  if (removed.rowsAffected !== 1) throw isLast

  await destroyOtherSessions(session.idHash)
}

export async function rotateRecoveryCodes(
  confirmed?: AuthenticationResponseJSON
) {
  await requireConfirmation("rotate-recovery-codes", confirmed)
  return replaceRecoveryCodes()
}

/**
 * Requires a passkey signature made for this action in this session. Without
 * one, throws an error that carries the options the browser needs to make it.
 * A stolen session is therefore not enough to change who can sign in.
 */
async function requireConfirmation(
  action: string,
  confirmed?: AuthenticationResponseJSON
) {
  const session = await requireActiveSession()
  const kind = confirmation(action, session.idHash)

  if (!confirmed) {
    throw new AuthError("Confirm it is you with a passkey.", {
      status: 403,
      details: {
        code: CONFIRMATION_REQUIRED,
        options: await createAssertionOptions(kind),
      },
    })
  }

  await verifyAssertion(confirmed, kind, "Confirmation expired. Try again.")
  return session
}

export async function createAuthenticationOptions() {
  return createAssertionOptions(SIGN_IN)
}

async function createAssertionOptions(kind: string) {
  const config = getAuthConfig()
  const passkeys = await listPasskeys()
  if (passkeys.length === 0) {
    throw new AuthError("This gallery is not set up yet")
  }

  const options = await generateAuthenticationOptions({
    rpID: config.rpID,
    userVerification: "required",
    allowCredentials: passkeys.map((passkey) => ({
      id: passkey.id,
      transports: passkey.transports,
    })),
  })

  await saveChallenge(kind, options.challenge)
  return options
}

export async function verifyAuthentication(
  response: AuthenticationResponseJSON,
  userAgent: string | null
) {
  await verifyAssertion(response, SIGN_IN, "Sign-in expired. Try again.")
  await createSession(userAgent)
}

async function verifyAssertion(
  response: AuthenticationResponseJSON,
  kind: string,
  expiredMessage: string
) {
  const config = getAuthConfig()
  const taken = await takeChallenge(kind)
  if (!taken) {
    throw new AuthError(expiredMessage)
  }

  const db = await getAuthDb()
  const result = await db.execute({
    sql: "SELECT id, public_key, counter, transports FROM passkeys WHERE id = ?",
    args: [response.id],
  })
  const passkey = result.rows[0]
  if (!passkey) {
    throw new AuthError("Unknown passkey")
  }

  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: taken.challenge,
    expectedOrigin: config.origins,
    expectedRPID: config.rpID,
    requireUserVerification: true,
    credential: {
      id: String(passkey.id),
      publicKey: new Uint8Array(Buffer.from(String(passkey.public_key), "base64url")),
      counter: Number(passkey.counter),
      transports: parseTransports(passkey.transports),
    },
  })

  if (!verification.verified) {
    throw new AuthError("Could not verify that passkey")
  }

  await db.execute({
    sql: "UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?",
    args: [verification.authenticationInfo.newCounter, Date.now(), response.id],
  })
}

export async function replaceRecoveryCodes() {
  const db = await getAuthDb()
  const codes = Array.from({ length: 8 }, () => createRecoveryCode())
  await db.batch(
    [
      "DELETE FROM recovery_codes",
      ...codes.map((code) => ({
        sql: "INSERT INTO recovery_codes (id, code_hash) VALUES (?, ?)",
        args: [randomId(12), hashSecret(normalizeRecoveryCode(code))],
      })),
    ],
    "write"
  )
  return codes
}

export async function consumeRecoveryCode(code: string, userAgent: string | null) {
  const normalized = normalizeRecoveryCode(code)
  if (normalized.length < 12) {
    throw new AuthError("Invalid recovery code")
  }

  const db = await getAuthDb()
  const result = await db.execute(
    "SELECT id, code_hash FROM recovery_codes WHERE used_at IS NULL"
  )

  for (const row of result.rows) {
    if (verifySecret(normalized, String(row.code_hash))) {
      // Only the request that flips used_at gets a session.
      const claimed = await db.execute({
        sql: "UPDATE recovery_codes SET used_at = ? WHERE id = ? AND used_at IS NULL",
        args: [Date.now(), String(row.id)],
      })
      if (claimed.rowsAffected !== 1) break
      const session = await createSession(userAgent)
      await db.execute({
        sql: "INSERT INTO challenges (id, kind, challenge, expires_at) VALUES (?, ?, '', ?)",
        args: [
          randomId(16),
          recoveryGrant(session),
          Date.now() + RECOVERY_GRANT_MS,
        ],
      })
      return
    }
  }

  throw new AuthError("Invalid recovery code")
}
