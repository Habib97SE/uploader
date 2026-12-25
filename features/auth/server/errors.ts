import "server-only"

export const REAUTH_REQUIRED = "reauth_required"

/**
 * An error whose message is safe to show to an anonymous caller. Anything else
 * thrown in an auth route is logged and replaced with the route's fallback.
 */
export class AuthError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, options: { status?: number; code?: string } = {}) {
    super(message)
    this.name = "AuthError"
    this.status = options.status
    this.code = options.code
  }
}
