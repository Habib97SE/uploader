import { LoginPanel } from "@/features/auth/components/login-panel"

export default function LoginPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-8">
        <div>
          <p className="text-xs font-medium text-primary">Uploader</p>
          <h1 className="font-heading text-lg font-semibold tracking-tight">
            Gallery backup
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This gallery is private. Sign in to continue.
          </p>
        </div>
        <LoginPanel />
      </main>
    </div>
  )
}
