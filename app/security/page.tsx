import { Suspense } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { SecurityLoader } from "@/features/auth/components/security-loader"

export default function SecurityPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-primary">Uploader</p>
            <h1 className="font-heading text-lg font-semibold tracking-tight">
              Security
            </h1>
          </div>
          <Button
            variant="outline"
            className="h-10 cursor-pointer touch-manipulation"
            nativeButton={false}
            render={<Link href="/" />}
          >
            Back
          </Button>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Checking your session…</p>}>
          <RequireAuth>
            <SecurityLoader />
          </RequireAuth>
        </Suspense>
      </main>
    </div>
  )
}
