export function RecoveryCodeList({ codes }: { codes: string[] }) {
  return (
    <ul className="grid gap-2 font-mono text-sm">
      {codes.map((code) => (
        <li key={code} className="rounded-lg bg-muted px-3 py-2">
          {code}
        </li>
      ))}
    </ul>
  )
}
