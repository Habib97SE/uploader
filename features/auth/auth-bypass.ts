export function isAuthBypassEnabled() {
  if (process.env.NODE_ENV === "production") return false
  if (process.env.VERCEL) return false
  if (process.env.AUTH_REQUIRED === "1") return false
  if (process.env.NODE_ENV === "development") return true
  return process.env.E2E_AUTH_BYPASS === "1"
}
