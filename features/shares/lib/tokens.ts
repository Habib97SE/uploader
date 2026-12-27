export function isShareToken(value: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(value)
}

export function isShareId(value: string) {
  return /^[A-Za-z0-9_-]{8,64}$/.test(value)
}

export function sharePath(token: string) {
  return `/s/${token}`
}

export function shareMediaPath(token: string, fileName?: string) {
  const path = `/api/shares/${token}/media`
  return fileName
    ? `${path}?fileName=${encodeURIComponent(fileName)}`
    : path
}

export function shareThumbPath(token: string, fileName: string) {
  return `/api/shares/${token}/thumb?fileName=${encodeURIComponent(fileName)}`
}
