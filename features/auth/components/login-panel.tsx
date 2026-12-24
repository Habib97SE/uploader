"use client"

import { startAuthentication, startRegistration } from "@simplewebauthn/browser"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

type Status = {
  configured: boolean
  signedIn: boolean
  setupAccess: boolean
}

async function readError(response: Response) {
  const data = (await response.json().catch(() => null)) as { error?: string } | null
  return data?.error || "Something went wrong"
}

export function LoginPanel() {
  const router = useRouter()
  const [status, setStatus] = useState<Status | null>(null)
  const [secret, setSecret] = useState("")
  const [recoveryCode, setRecoveryCode] = useState("")
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showRecovery, setShowRecovery] = useState(false)

  useEffect(() => {
    void fetch("/api/auth/status")
      .then((response) => response.json())
      .then((data: Status) => {
        if (data.signedIn) {
          router.replace("/")
          return
        }
        setStatus(data)
      })
      .catch(() => setError("Could not load sign-in"))
  }, [router])

  async function unlockSetup() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setStatus((current) =>
        current ? { ...current, setupAccess: true } : current
      )
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Setup failed")
    } finally {
      setBusy(false)
    }
  }

  async function createPasskey() {
    setBusy(true)
    setError(null)
    try {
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
      const result = (await verifyResponse.json()) as {
        recoveryCodes: string[] | null
      }
      if (result.recoveryCodes?.length) {
        setRecoveryCodes(result.recoveryCodes)
        return
      }
      router.replace("/")
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not create a passkey"
      )
    } finally {
      setBusy(false)
    }
  }

  async function signIn() {
    setBusy(true)
    setError(null)
    try {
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
      router.replace("/")
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in")
    } finally {
      setBusy(false)
    }
  }

  async function recover() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/auth/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: recoveryCode }),
      })
      if (!response.ok) throw new Error(await readError(response))
      router.replace("/security")
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not use that recovery code"
      )
    } finally {
      setBusy(false)
    }
  }

  if (recoveryCodes) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Save these recovery codes</CardTitle>
          <CardDescription>
            Store them offline. Each code works once if every passkey is gone.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="grid gap-2 font-mono text-sm">
            {recoveryCodes.map((code) => (
              <li key={code} className="rounded-lg bg-muted px-3 py-2">
                {code}
              </li>
            ))}
          </ul>
          <Button
            className="h-11 w-full cursor-pointer touch-manipulation"
            onClick={() => {
              router.replace("/")
              router.refresh()
            }}
          >
            I saved these codes
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {status?.configured ? "Sign in" : "Set up your gallery"}
        </CardTitle>
        <CardDescription>
          {status?.configured
            ? "Use Face ID, Touch ID, or a passkey from one of your devices."
            : "Only you can claim this gallery. Enter the setup secret, then create a passkey."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Could not continue</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {!status ? (
          <p className="text-sm text-muted-foreground">Checking this gallery…</p>
        ) : null}

        {status && !status.configured && !status.setupAccess ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void unlockSetup()
            }}
          >
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Setup secret</span>
              <input
                type="password"
                autoComplete="off"
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
                className="h-11 w-full rounded-xl border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </label>
            <Button
              type="submit"
              disabled={busy || !secret}
              className="h-11 w-full cursor-pointer touch-manipulation"
            >
              Continue
            </Button>
          </form>
        ) : null}

        {status && !status.configured && status.setupAccess ? (
          <Button
            className="h-11 w-full cursor-pointer touch-manipulation"
            disabled={busy}
            onClick={() => void createPasskey()}
          >
            Create passkey with Face ID
          </Button>
        ) : null}

        {status?.configured ? (
          <div className="space-y-3">
            <Button
              className="h-11 w-full cursor-pointer touch-manipulation"
              disabled={busy}
              onClick={() => void signIn()}
            >
              Sign in with Face ID
            </Button>
            <Button
              variant="ghost"
              className="h-11 w-full cursor-pointer touch-manipulation"
              onClick={() => setShowRecovery((value) => !value)}
            >
              Use a recovery code
            </Button>
            {showRecovery ? (
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  void recover()
                }}
              >
                <input
                  value={recoveryCode}
                  onChange={(event) => setRecoveryCode(event.target.value)}
                  placeholder="XXXX-XXXX-XXXX"
                  autoComplete="one-time-code"
                  className="h-11 w-full rounded-xl border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                <Button
                  type="submit"
                  variant="outline"
                  disabled={busy || !recoveryCode}
                  className="h-11 w-full cursor-pointer touch-manipulation"
                >
                  Unlock with recovery code
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
