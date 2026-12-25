import "server-only"

export const CONFIRMATION_REQUIRED = "confirmation_required"

/**
 * An error whose message is safe to show to an anonymous caller. Anything else
 * thrown in an auth route is logged and replaced with the route's fallback.
 */
export class AuthError extends Error {
  readonly status?: number
  /** Extra fields for the JSON body, such as a machine-readable code. */
  readonly details?: Record<string, unknown>

  constructor(
    message: string,
    options: { status?: number; details?: Record<string, unknown> } = {}
  ) {
    super(message)
    this.name = "AuthError"
    this.status = options.status
    this.details = options.details
  }
}
