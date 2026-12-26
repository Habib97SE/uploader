export type CollectionSummary = {
  id: string
  name: string
  itemCount: number
  coverFileName: string | null
  createdAt: number
  updatedAt: number
}

export type CollectionDetail = CollectionSummary & {
  fileNames: string[]
}

export type CollectionMembership = {
  id: string
  name: string
  containsFile: boolean
}
