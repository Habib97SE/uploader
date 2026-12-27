import { describe, expect, test } from "vitest"

import {
  neighborIndex,
  shouldOpenLightbox,
  swipeDirection,
} from "@/features/files/lib/lightbox"

describe("swipeDirection", () => {
  test("reads a left swipe as next and a right swipe as previous", () => {
    expect(swipeDirection({ x: 180, y: 40 }, { x: 80, y: 44 })).toBe("next")
    expect(swipeDirection({ x: 80, y: 40 }, { x: 180, y: 36 })).toBe("previous")
  })

  test("ignores short or mostly vertical gestures", () => {
    expect(swipeDirection({ x: 100, y: 40 }, { x: 70, y: 42 })).toBeNull()
    expect(swipeDirection({ x: 100, y: 40 }, { x: 40, y: 140 })).toBeNull()
  })
})

describe("neighborIndex", () => {
  test("moves within the gallery and stops at the ends", () => {
    expect(neighborIndex(1, 1, 3)).toBe(2)
    expect(neighborIndex(1, -1, 3)).toBe(0)
    expect(neighborIndex(0, -1, 3)).toBe(0)
    expect(neighborIndex(2, 1, 3)).toBe(2)
    expect(neighborIndex(0, 1, 0)).toBe(0)
  })
})

describe("shouldOpenLightbox", () => {
  test("opens on a plain primary click and leaves modified clicks to the browser", () => {
    expect(
      shouldOpenLightbox({
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
      })
    ).toBe(true)
    expect(
      shouldOpenLightbox({
        button: 0,
        metaKey: true,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
      })
    ).toBe(false)
    expect(
      shouldOpenLightbox({
        button: 1,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
      })
    ).toBe(false)
  })
})
