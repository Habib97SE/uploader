export class FileDeleteError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "FileDeleteError"
    this.status = status
  }
}
