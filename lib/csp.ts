const isDevelopment = () => process.env.NODE_ENV === "development"

/**
 * Policy for HTML pages. Next.js reads the nonce from the request's
 * Content-Security-Policy header and adds it to every script it renders.
 */
export function pageContentSecurityPolicy(nonce: string) {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    // React only needs eval for its development error overlay.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment() ? " 'unsafe-eval'" : ""}`,
    "connect-src 'self' https://*.backblaze.com https://*.backblazeb2.com",
  ].join("; ")
}

/**
 * Policy for API responses, including stored files opened in their own tab.
 * Nothing served from here may run script.
 */
export const API_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "img-src 'self'",
  "media-src 'self'",
  "style-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ")
