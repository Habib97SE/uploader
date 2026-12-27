export type ShareAccess = {
  openedAt: number
  ip: string | null
  device: string
}

export type ShareSummary = {
  id: string
  fileName: string | null
  collectionId: string | null
  createdAt: number
  expiresAt: number | null
  pinRequired: boolean
  lastOpenedAt: number | null
  openCount: number
  accesses: ShareAccess[]
}

export type CreatedShare = ShareSummary & {
  path: string
}

export type PublicShareFile = {
  fileName: string
  contentType: string
}

export type PublicShare = {
  kind: "file"
  fileName: string
  contentType: string
  expiresAt: number | null
}

export type PublicCollectionShare = {
  kind: "collection"
  collectionId: string
  name: string
  files: PublicShareFile[]
  expiresAt: number | null
}

export type PublicShareView =
  | { status: "unavailable" }
  | { status: "locked"; challenge: string }
  | ({ status: "open" } & (PublicShare | PublicCollectionShare))
