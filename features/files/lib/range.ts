const SINGLE_BYTE_RANGE = /^bytes=(\d+-\d*|-\d+)$/i

/** Returns a single `bytes=` Range value, or null when the header should be ignored. */
export function requestedByteRange(header: string | null): string | null {
  if (!header) return null
  const value = header.trim()
  return SINGLE_BYTE_RANGE.test(value) ? value : null
}

export type ResolvedByteRange = {
  start: number
  end: number
}

/** Resolves a single `bytes=` range against a known object size. */
export function resolveByteRange(
  range: string,
  size: number
): ResolvedByteRange | null {
  if (!Number.isFinite(size) || size <= 0) return null

  const suffix = /^bytes=-(\d+)$/i.exec(range)
  if (suffix) {
    const length = Number(suffix[1])
    if (!Number.isFinite(length) || length <= 0) return null
    return { start: Math.max(size - length, 0), end: size - 1 }
  }

  const match = /^bytes=(\d+)-(\d*)$/i.exec(range)
  if (!match) return null

  const start = Number(match[1])
  const end = match[2] === "" ? size - 1 : Number(match[2])
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start >= size ||
    start > end
  ) {
    return null
  }

  return { start, end: Math.min(end, size - 1) }
}

export function unsatisfiedContentRange(size: number | string | null) {
  return size == null || size === "" ? "bytes */*" : `bytes */${size}`
}

export function normalizeContentRange(
  value: string | null,
  size?: number | string | null
) {
  if (!value) {
    return size == null || size === "" ? null : unsatisfiedContentRange(size)
  }
  const trimmed = value.trim()
  if (trimmed.startsWith("bytes ")) return trimmed
  if (trimmed.startsWith("*/") || /^\d+-\d+\/[\d*]+$/.test(trimmed)) {
    return `bytes ${trimmed}`
  }
  return trimmed
}
