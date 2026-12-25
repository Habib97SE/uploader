import { startAuthentication, startRegistration } from "@simplewebauthn/browser"

export async function readError(response: Response) {
  const data = (await response.json().catch(() => null)) as {
    error?: string
  } | null
  return data?.error || "Something went wrong"
}

export async function signInWithPasskey() {
  const optionsResponse = await fetch("/api/auth/login/options", {
    method: "POST",
  })
  if (!optionsResponse.ok) throw new Error(await readError(optionsResponse))
  const optionsJSON = await optionsResponse.json()
  const assertion = await startAuthentication({ optionsJSON })
  const verifyResponse = await fetch("/api/auth/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(assertion),
  })
  if (!verifyResponse.ok) throw new Error(await readError(verifyResponse))
}

/**
 * Sends a request that needs a recent sign-in. If the server says the sign-in
 * is too old, asks for a passkey and sends the request once more.
 */
export async function fetchWithRecentSignIn(url: string, init: RequestInit) {
  const response = await fetch(url, init)
  if (response.status !== 403) return response

  const data = (await response.clone().json().catch(() => null)) as {
    code?: string
  } | null
  if (data?.code !== "reauth_required") return response

  await signInWithPasskey()
  return fetch(url, init)
}

export async function registerPasskey() {
  const optionsResponse = await fetchWithRecentSignIn(
    "/api/auth/register/options",
    { method: "POST" }
  )
  if (!optionsResponse.ok) throw new Error(await readError(optionsResponse))
  const optionsJSON = await optionsResponse.json()
  const attestation = await startRegistration({ optionsJSON })
  const verifyResponse = await fetch("/api/auth/register/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(attestation),
  })
  if (!verifyResponse.ok) throw new Error(await readError(verifyResponse))
  return (await verifyResponse.json()) as {
    recoveryCodes: string[] | null
  }
}
