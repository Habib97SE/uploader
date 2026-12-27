import "server-only"

import { isCollectionId } from "@/features/collections/lib/names"
import type { CollectionSummary } from "@/features/collections/lib/types"
import { CollectionError } from "@/features/collections/server/errors"
import { parseSelectedFileNames } from "@/features/files/lib/selection"
import { listFiles } from "@/features/files/server"
import type { StoredFile } from "@/features/files/lib/types"
import { isSafeObjectKey } from "@/lib/storage"
import { getDb } from "@/lib/db"

export type CollectionRow = {
  id: string
  name: string
  cover_file_name: string | null
  created_at: number
  updated_at: number
}

function asNullableString(value: unknown) {
  return typeof value === "string" && value ? value : null
}

export type ItemRow = {
  collection_id: string
  file_name: string
  file_id: string | null
  added_at: number
}

export function asString(value: unknown) {
  return typeof value === "string" ? value : ""
}

export function asNumber(value: unknown) {
  return typeof value === "number" ? value : Number(value) || 0
}

export async function loadCatalog() {
  const files = await listFiles()
  return {
    files,
    byName: new Map(files.map((file) => [file.fileName, file])),
  }
}

export function requireFileName(value: unknown) {
  if (typeof value !== "string" || !isSafeObjectKey(value)) {
    throw new CollectionError("Missing file name")
  }
  return value
}

export function requireFileNames(value: unknown) {
  const parsed = parseSelectedFileNames(
    Array.isArray(value) ? value : typeof value === "string" ? [value] : value,
    "Add at most 100 files at a time"
  )
  if ("error" in parsed) {
    throw new CollectionError(parsed.error)
  }
  return parsed.fileNames.map((fileName) => requireFileName(fileName))
}

export function requireCollectionId(value: string) {
  if (!isCollectionId(value)) {
    throw new CollectionError("Collection not found", 404)
  }
  return value
}

export async function getCollectionRow(id: string) {
  const db = await getDb()
  const result = await db.execute({
    sql: "SELECT id, name, cover_file_name, created_at, updated_at FROM collections WHERE id = ?",
    args: [id],
  })
  const row = result.rows[0]
  if (!row) {
    throw new CollectionError("Collection not found", 404)
  }
  return {
    id: asString(row.id),
    name: asString(row.name),
    cover_file_name: asNullableString(row.cover_file_name),
    created_at: asNumber(row.created_at),
    updated_at: asNumber(row.updated_at),
  } satisfies CollectionRow
}

export async function listItemRows(collectionId?: string) {
  const db = await getDb()
  const result = collectionId
    ? await db.execute({
        sql: "SELECT collection_id, file_name, file_id, added_at FROM collection_items WHERE collection_id = ? ORDER BY added_at DESC",
        args: [collectionId],
      })
    : await db.execute(
        "SELECT collection_id, file_name, file_id, added_at FROM collection_items ORDER BY added_at DESC"
      )

  return result.rows.map((row) => ({
    collection_id: asString(row.collection_id),
    file_name: asString(row.file_name),
    file_id: typeof row.file_id === "string" ? row.file_id : null,
    added_at: asNumber(row.added_at),
  })) satisfies ItemRow[]
}

export function summarizeCollection(
  row: CollectionRow,
  items: ItemRow[],
  catalog: Map<string, StoredFile>
): CollectionSummary {
  const present = items.filter((item) => catalog.has(item.file_name))
  const chosenCover =
    row.cover_file_name &&
    present.some((item) => item.file_name === row.cover_file_name)
      ? row.cover_file_name
      : null
  return {
    id: row.id,
    name: row.name,
    itemCount: present.length,
    coverFileName: chosenCover ?? present[0]?.file_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
