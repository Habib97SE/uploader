export type UploadCheckpoint = {
  fingerprint: string
  sessionId: string
  fileName: string
  size: number
  lastModified: number
  createdAt: number
}

const DB_NAME = "gallery-upload-resume"
const STORE = "checkpoints"

async function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return null
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "fingerprint" })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error("Could not open upload history"))
    request.onblocked = () => reject(new Error("Close other gallery tabs to open upload history"))
  })
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await openDb()
  if (!db) return undefined
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = action(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = tx.onabort = () => reject(new Error("Could not save upload history"))
    })
  } finally { db.close() }
}

// Memory fallback still permits retries when browser storage is unavailable.
const memory = new Map<string, UploadCheckpoint>()

export async function saveCheckpoint(checkpoint: UploadCheckpoint) {
  memory.set(checkpoint.fingerprint, checkpoint)
  try { await transact("readwrite", store => store.put(checkpoint)) } catch { /* Retry can continue in this tab. */ }
}

export async function getCheckpoint(fingerprint: string) {
  try {
    return await transact<UploadCheckpoint | undefined>("readonly", store => store.get(fingerprint)) ?? memory.get(fingerprint)
  } catch { return memory.get(fingerprint) }
}

export async function listCheckpoints(): Promise<UploadCheckpoint[]> {
  try { return await transact<UploadCheckpoint[]>("readonly", store => store.getAll()) ?? [...memory.values()] }
  catch { return [...memory.values()] }
}

export async function removeCheckpoint(fingerprint: string) {
  memory.delete(fingerprint)
  try { await transact("readwrite", store => store.delete(fingerprint)) } catch { /* Expired server sessions are also cleaned up. */ }
}

export async function fileFingerprint(file: File) {
  const sampleSize = 1024 * 1024
  const first = await file.slice(0, sampleSize).arrayBuffer()
  const last = await file.slice(Math.max(sampleSize, file.size - sampleSize)).arrayBuffer()
  const metadata = new TextEncoder().encode(JSON.stringify([file.name, file.size, file.lastModified]))
  const sample = new Uint8Array(metadata.length + first.byteLength + last.byteLength)
  sample.set(metadata)
  sample.set(new Uint8Array(first), metadata.length)
  sample.set(new Uint8Array(last), metadata.length + first.byteLength)
  const digest = await crypto.subtle.digest("SHA-256", sample)
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("")
}
