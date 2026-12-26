export class ShareError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "ShareError"
    this.status = status
  }
}
