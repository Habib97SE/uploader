export default function ShareLoading() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b px-4 py-3">
        <div className="mx-auto w-full max-w-3xl">
          <p className="text-xs font-medium text-primary">Uploader</p>
          <p className="font-heading text-lg font-semibold tracking-tight">
            Shared file
          </p>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6">
        <div className="rounded-xl bg-card p-4 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Loading shared file…
        </div>
      </main>
    </div>
  )
}
