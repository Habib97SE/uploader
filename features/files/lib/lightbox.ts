export const SWIPE_THRESHOLD_PX = 48

export type SwipePoint = {
  x: number
  y: number
}

export function swipeDirection(
  start: SwipePoint,
  end: SwipePoint,
  threshold = SWIPE_THRESHOLD_PX
): "previous" | "next" | null {
  const dx = end.x - start.x
  const dy = end.y - start.y

  if (Math.abs(dx) < threshold) return null
  if (Math.abs(dx) <= Math.abs(dy)) return null
  return dx < 0 ? "next" : "previous"
}

export function neighborIndex(index: number, delta: number, length: number) {
  if (length <= 0) return 0
  const next = index + delta
  if (next < 0) return 0
  if (next >= length) return length - 1
  return next
}

export function shouldOpenLightbox(event: {
  button: number
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  )
}
