export function isE2eAuthBypassEnabled() {
  if (process.env.NODE_ENV === "production") return false
  if (process.env.VERCEL) return false
  return process.env.E2E_AUTH_BYPASS === "1"
}
