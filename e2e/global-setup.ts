import { mkdir, rm } from "node:fs/promises"
import path from "node:path"

const AUTH_DB_FILES = [
  "e2e-auth.sqlite",
  "e2e-auth.sqlite-wal",
  "e2e-auth.sqlite-shm",
  "e2e-login.sqlite",
  "e2e-login.sqlite-wal",
  "e2e-login.sqlite-shm",
  "e2e-error.sqlite",
  "e2e-error.sqlite-wal",
  "e2e-error.sqlite-shm",
]

export default async function globalSetup() {
  const dataDir = path.join(process.cwd(), ".data")
  await mkdir(dataDir, { recursive: true })

  await Promise.all(
    AUTH_DB_FILES.map((fileName) =>
      rm(path.join(dataDir, fileName), { force: true })
    )
  )
}
