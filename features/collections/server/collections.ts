import "server-only"

import { randomBytes } from "node:crypto"

import { io } from "next/cache"

import {
  collectionNameKey,
  isCollectionId,
  normalizeCollectionName,
} from "@/features/collections/lib/names"
import type {
  CollectionDetail,
  CollectionMembership,
  CollectionSummary,
} from "@/features/collections/lib/types"
import { CollectionError } from "@/features/collections/server/errors"
import { listFiles } from "@/features/files/server"
import type { StoredFile } from "@/features/files/lib/types"
import { isSafeObjectKey } from "@/lib/storage"
import { getDb } from "@/lib/db"

type CollectionRow = {
  id: string
  name: string
  created_at: number
  updated_at: number
}

type ItemRow = {
  collection_id: string
  file_name: string
  file_id: string | null
  added_at: number
}

function newCollectionId() {
  return randomBytes(16).toString("base64url")
}

function asString(value: unknown) {
  return typeof value === "string" ? value : ""
}

function asNumber(value: unknown) {
  return typeof value === "number" ? value : Number(value) || 0
}

function isUniqueConflict(error: unknown) {
  return (
    error instanceof Error &&
    /UNIQUE constraint failed/i.test(error.message)
  )
}

async function loadCatalog() {
  const files = await listFiles()
  return {
    files,
    byName: new Map(files.map((file) => [file.fileName, file])),
  }
}

function requireName(value: unknown) {
  const name = normalizeCollectionName(value)
  if (!name) {
    throw new CollectionError("Enter a collection name up to 60 characters")
  }
  return name
}

function requireFileName(value: unknown) {
  if (typeof value !== "string" || !isSafeObjectKey(value)) {
    throw new CollectionError("Missing file name")
  }
  return value
}

function requireCollectionId(value: string) {
  if (!isCollectionId(value)) {
    throw new CollectionError("Collection not found", 404)
  }
  return value
}

async function getCollectionRow(id: string) {
  const db = await getDb()
  const result = await db.execute({
    sql: "SELECT id, name, created_at, updated_at FROM collections WHERE id = ?",
    args: [id],
  })
  const row = result.rows[0]
  if (!row) {
    throw new CollectionError("Collection not found", 404)
  }
  return {
    id: asString(row.id),
    name: asString(row.name),
    created_at: asNumber(row.created_at),
    updated_at: asNumber(row.updated_at),
  } satisfies CollectionRow
}

async function listItemRows(collectionId?: string) {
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

function summarizeCollection(
  row: CollectionRow,
  items: ItemRow[],
  catalog: Map<string, StoredFile>
): CollectionSummary {
  const present = items.filter((item) => catalog.has(item.file_name))
  return {
    id: row.id,
    name: row.name,
    itemCount: present.length,
    coverFileName: present[0]?.file_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function listCollections(
  catalogFiles?: StoredFile[]
): Promise<CollectionSummary[]> {
  await io()
  const db = await getDb()
  const catalog = catalogFiles
    ? new Map(catalogFiles.map((file) => [file.fileName, file]))
    : (await loadCatalog()).byName

  const collections = await db.execute(
    "SELECT id, name, created_at, updated_at FROM collections ORDER BY updated_at DESC, name ASC"
  )
  const items = await listItemRows()
  const itemsByCollection = new Map<string, ItemRow[]>()

  for (const item of items) {
    const current = itemsByCollection.get(item.collection_id) ?? []
    current.push(item)
    itemsByCollection.set(item.collection_id, current)
  }

  return collections.rows.map((row) =>
    summarizeCollection(
      {
        id: asString(row.id),
        name: asString(row.name),
        created_at: asNumber(row.created_at),
        updated_at: asNumber(row.updated_at),
      },
      itemsByCollection.get(asString(row.id)) ?? [],
      catalog
    )
  )
}

export async function listCollectionMembership(
  fileName: string
): Promise<CollectionMembership[]> {
  await io()
  const safeName = requireFileName(fileName)
  const db = await getDb()
  const collections = await db.execute(
    "SELECT id, name FROM collections ORDER BY name ASC"
  )
  const items = await db.execute({
    sql: "SELECT collection_id FROM collection_items WHERE file_name = ?",
    args: [safeName],
  })
  const memberOf = new Set(items.rows.map((row) => asString(row.collection_id)))

  return collections.rows.map((row) => ({
    id: asString(row.id),
    name: asString(row.name),
    containsFile: memberOf.has(asString(row.id)),
  }))
}

export async function getCollection(
  id: string,
  catalogFiles?: StoredFile[]
): Promise<CollectionDetail> {
  await io()
  const collectionId = requireCollectionId(id)
  const row = await getCollectionRow(collectionId)
  const catalog = catalogFiles
    ? new Map(catalogFiles.map((file) => [file.fileName, file]))
    : (await loadCatalog()).byName
  const items = await listItemRows(collectionId)
  const summary = summarizeCollection(row, items, catalog)
  const fileNames = items
    .map((item) => item.file_name)
    .filter((fileName) => catalog.has(fileName))

  return { ...summary, fileNames }
}

export async function createCollection(nameValue: unknown) {
  await io()
  const name = requireName(nameValue)
  const db = await getDb()
  const now = Date.now()
  const id = newCollectionId()

  try {
    await db.execute({
      sql: "INSERT INTO collections (id, name, name_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      args: [id, name, collectionNameKey(name), now, now],
    })
  } catch (error) {
    if (isUniqueConflict(error)) {
      throw new CollectionError("A collection with that name already exists", 409)
    }
    throw error
  }

  return getCollection(id, [])
}

export async function renameCollection(id: string, nameValue: unknown) {
  await io()
  const collectionId = requireCollectionId(id)
  await getCollectionRow(collectionId)
  const name = requireName(nameValue)
  const db = await getDb()

  try {
    await db.execute({
      sql: "UPDATE collections SET name = ?, name_key = ?, updated_at = ? WHERE id = ?",
      args: [name, collectionNameKey(name), Date.now(), collectionId],
    })
  } catch (error) {
    if (isUniqueConflict(error)) {
      throw new CollectionError("A collection with that name already exists", 409)
    }
    throw error
  }

  return getCollection(collectionId)
}

export async function deleteCollection(id: string) {
  await io()
  const collectionId = requireCollectionId(id)
  await getCollectionRow(collectionId)
  const db = await getDb()

  await db.batch(
    [
      {
        sql: "DELETE FROM collection_items WHERE collection_id = ?",
        args: [collectionId],
      },
      {
        sql: "DELETE FROM collections WHERE id = ?",
        args: [collectionId],
      },
    ],
    "write"
  )
}

export async function addFileToCollection(id: string, fileNameValue: unknown) {
  await io()
  const collectionId = requireCollectionId(id)
  await getCollectionRow(collectionId)
  const fileName = requireFileName(fileNameValue)
  const { byName } = await loadCatalog()
  const file = byName.get(fileName)

  if (!file) {
    throw new CollectionError("That file is not in the gallery", 404)
  }

  const db = await getDb()
  const now = Date.now()
  await db.execute({
    sql: `INSERT INTO collection_items (collection_id, file_name, file_id, added_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(collection_id, file_name) DO NOTHING`,
    args: [collectionId, fileName, file.fileId, now],
  })
  await db.execute({
    sql: "UPDATE collections SET updated_at = ? WHERE id = ?",
    args: [now, collectionId],
  })

  return getCollection(collectionId)
}

export async function removeFileFromCollection(
  id: string,
  fileNameValue: unknown
) {
  await io()
  const collectionId = requireCollectionId(id)
  await getCollectionRow(collectionId)
  const fileName = requireFileName(fileNameValue)
  const db = await getDb()
  const now = Date.now()

  await db.execute({
    sql: "DELETE FROM collection_items WHERE collection_id = ? AND file_name = ?",
    args: [collectionId, fileName],
  })
  await db.execute({
    sql: "UPDATE collections SET updated_at = ? WHERE id = ?",
    args: [now, collectionId],
  })

  return getCollection(collectionId)
}

export function filesInCollection(
  files: StoredFile[],
  fileNames: string[]
): StoredFile[] {
  const allowed = new Set(fileNames)
  return files.filter((file) => allowed.has(file.fileName))
}
