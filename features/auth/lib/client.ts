import { startRegistration } from "@simplewebauthn/browser"

export async function readError(response: Response) {
  const data = (await response.json().catch(() => null)) as {
    error?: string
  } | null
  return data?.error || "Something went wrong"
}

export async function registerPasskey() {
  const optionsResponse = await fetch("/api/auth/register/options", {
    method: "POST",
  })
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
