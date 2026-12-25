import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser"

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
 * Sends a request that changes who can sign in. The server answers with a
 * challenge made for that exact request; the owner signs it with a passkey and
 * the request is sent again with the signature.
 */
export async function fetchWithConfirmation(
  url: string,
  method: "POST" | "DELETE",
  body: Record<string, unknown> = {}
) {
  const send = (payload: Record<string, unknown>) =>
    fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

  const response = await send(body)
  if (response.status !== 403) return { response, confirmed: false }

  const data = (await response.clone().json().catch(() => null)) as {
    code?: string
    options?: PublicKeyCredentialRequestOptionsJSON
  } | null
  if (data?.code !== "confirmation_required" || !data.options) {
    return { response, confirmed: false }
  }

  const confirmation = await startAuthentication({ optionsJSON: data.options })
  return { response: await send({ ...body, confirmation }), confirmed: true }
}

export async function startPasskeyRegistration() {
  const { response, confirmed } = await fetchWithConfirmation(
    "/api/auth/register/options",
    "POST"
  )
  if (!response.ok) throw new Error(await readError(response))
  const optionsJSON =
    (await response.json()) as PublicKeyCredentialCreationOptionsJSON
  return { optionsJSON, confirmed }
}

export async function finishPasskeyRegistration(
  optionsJSON: PublicKeyCredentialCreationOptionsJSON
) {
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

/** Creates the first passkey, which needs no confirmation. */
export async function registerPasskey() {
  const { optionsJSON } = await startPasskeyRegistration()
  return finishPasskeyRegistration(optionsJSON)
}
