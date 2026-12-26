export class CollectionError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "CollectionError"
    this.status = status
  }
}
