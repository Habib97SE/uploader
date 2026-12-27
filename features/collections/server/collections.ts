import "server-only"

import { randomBytes } from "node:crypto"

import { io } from "next/cache"

import {
  collectionNameKey,
  normalizeCollectionName,
} from "@/features/collections/lib/names"
import type {
  CollectionDetail,
  CollectionSummary,
} from "@/features/collections/lib/types"
import { CollectionError } from "@/features/collections/server/errors"
import {
  asNumber,
  asString,
  getCollectionRow,
  listItemRows,
  loadCatalog,
  requireCollectionId,
  requireFileName,
  summarizeCollection,
} from "@/features/collections/server/rows"
import type { StoredFile } from "@/features/files/lib/types"
import { getDb } from "@/lib/db"

function newCollectionId() {
  return randomBytes(16).toString("base64url")
}

function isUniqueConflict(error: unknown) {
  return (
    error instanceof Error &&
    /UNIQUE constraint failed/i.test(error.message)
  )
}

function requireName(value: unknown) {
  const name = normalizeCollectionName(value)
  if (!name) {
    throw new CollectionError("Enter a collection name up to 60 characters")
  }
  return name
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
    "SELECT id, name, cover_file_name, created_at, updated_at FROM collections ORDER BY updated_at DESC, name ASC"
  )
  const items = await listItemRows()
  const itemsByCollection = new Map<string, typeof items>()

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
        cover_file_name:
          typeof row.cover_file_name === "string" && row.cover_file_name
            ? row.cover_file_name
            : null,
        created_at: asNumber(row.created_at),
        updated_at: asNumber(row.updated_at),
      },
      itemsByCollection.get(asString(row.id)) ?? [],
      catalog
    )
  )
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

export async function setCollectionCover(id: string, coverFileNameValue: unknown) {
  await io()
  const collectionId = requireCollectionId(id)
  await getCollectionRow(collectionId)

  let coverFileName: string | null = null
  if (coverFileNameValue != null && coverFileNameValue !== "") {
    if (typeof coverFileNameValue !== "string") {
      throw new CollectionError("That file is not in this collection", 404)
    }
    coverFileName = requireFileName(coverFileNameValue)
    const [items, catalog] = await Promise.all([
      listItemRows(collectionId),
      loadCatalog(),
    ])
    const inCollection = items.some((item) => item.file_name === coverFileName)
    if (!inCollection || !catalog.byName.has(coverFileName)) {
      throw new CollectionError("That file is not in this collection", 404)
    }
  }

  const db = await getDb()
  await db.execute({
    sql: "UPDATE collections SET cover_file_name = ?, updated_at = ? WHERE id = ?",
    args: [coverFileName, Date.now(), collectionId],
  })

  return getCollection(collectionId)
}

export async function deleteCollection(id: string) {
  await io()
  const collectionId = requireCollectionId(id)
  await getCollectionRow(collectionId)
  const db = await getDb()
  const now = Date.now()

  await db.batch(
    [
      {
        sql: "DELETE FROM collection_items WHERE collection_id = ?",
        args: [collectionId],
      },
      {
        sql: "UPDATE collection_shares SET revoked_at = ? WHERE collection_id = ? AND revoked_at IS NULL",
        args: [now, collectionId],
      },
      {
        sql: "DELETE FROM collections WHERE id = ?",
        args: [collectionId],
      },
    ],
    "write"
  )
}
