import "server-only"

import { io } from "next/cache"

import type { CollectionMembership } from "@/features/collections/lib/types"
import { getCollection } from "@/features/collections/server/collections"
import { CollectionError } from "@/features/collections/server/errors"
import {
  asString,
  getCollectionRow,
  loadCatalog,
  requireCollectionId,
  requireFileName,
  requireFileNames,
} from "@/features/collections/server/rows"
import type { StoredFile } from "@/features/files/lib/types"
import { getDb } from "@/lib/db"

export async function listCollectionMembership(
  fileNameOrNames: string | string[]
): Promise<CollectionMembership[]> {
  await io()
  const fileNames = requireFileNames(fileNameOrNames)
  const db = await getDb()
  const collections = await db.execute(
    "SELECT id, name FROM collections ORDER BY name ASC"
  )
  const placeholders = fileNames.map(() => "?").join(", ")
  const items = await db.execute({
    sql: `SELECT collection_id, file_name FROM collection_items WHERE file_name IN (${placeholders})`,
    args: fileNames,
  })
  const members = new Map<string, Set<string>>()

  for (const row of items.rows) {
    const collectionId = asString(row.collection_id)
    const current = members.get(collectionId) ?? new Set<string>()
    current.add(asString(row.file_name))
    members.set(collectionId, current)
  }

  return collections.rows.map((row) => {
    const id = asString(row.id)
    const present = members.get(id)
    return {
      id,
      name: asString(row.name),
      containsFile: Boolean(
        present && fileNames.every((fileName) => present.has(fileName))
      ),
    }
  })
}

export async function addFileToCollection(id: string, fileNameValue: unknown) {
  return addFilesToCollection(id, fileNameValue)
}

export async function addFilesToCollection(id: string, fileNamesValue: unknown) {
  await io()
  const collectionId = requireCollectionId(id)
  await getCollectionRow(collectionId)
  const fileNames = requireFileNames(fileNamesValue)
  const { byName } = await loadCatalog()
  const files = fileNames.map((fileName) => {
    const file = byName.get(fileName)
    if (!file) {
      throw new CollectionError(
        fileNames.length === 1
          ? "That file is not in the gallery"
          : "One or more files are not in the gallery",
        404
      )
    }
    return file
  })

  const db = await getDb()
  const now = Date.now()
  await db.batch(
    [
      ...files.map((file) => ({
        sql: `INSERT INTO collection_items (collection_id, file_name, file_id, added_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection_id, file_name) DO NOTHING`,
        args: [collectionId, file.fileName, file.fileId, now],
      })),
      {
        sql: "UPDATE collections SET updated_at = ? WHERE id = ?",
        args: [now, collectionId],
      },
    ],
    "write"
  )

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
    sql: "UPDATE collections SET cover_file_name = CASE WHEN cover_file_name = ? THEN NULL ELSE cover_file_name END, updated_at = ? WHERE id = ?",
    args: [fileName, now, collectionId],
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
