export type ShareAccess = {
  openedAt: number
  ip: string | null
  device: string
}

export type ShareSummary = {
  id: string
  fileName: string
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

export type PublicShare = {
  fileName: string
  contentType: string
  expiresAt: number | null
}

export type PublicShareView =
  | { status: "unavailable" }
  | { status: "locked"; challenge: string }
  | ({ status: "open" } & PublicShare)
