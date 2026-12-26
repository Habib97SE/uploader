export type ShareSummary = {
  id: string
  fileName: string
  createdAt: number
  expiresAt: number | null
}

export type CreatedShare = ShareSummary & {
  path: string
}

export type PublicShare = {
  fileName: string
  contentType: string
  expiresAt: number | null
}
