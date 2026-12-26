import { describe, expect, test } from "vitest"

import {
  collectionNameKey,
  isCollectionId,
  normalizeCollectionName,
} from "@/features/collections/lib/names"

describe("collection names", () => {
  test("trims and collapses whitespace", () => {
    expect(normalizeCollectionName("  Summer   trip  ")).toBe("Summer trip")
  })

  test("rejects empty or oversized names", () => {
    expect(normalizeCollectionName("")).toBeNull()
    expect(normalizeCollectionName("   ")).toBeNull()
    expect(normalizeCollectionName("a".repeat(61))).toBeNull()
    expect(normalizeCollectionName(12)).toBeNull()
  })

  test("compares names without case", () => {
    expect(collectionNameKey("Favorites")).toBe("favorites")
  })

  test("accepts generated collection ids", () => {
    expect(isCollectionId("abcdEFGH_12-3")).toBe(true)
    expect(isCollectionId("../etc")).toBe(false)
    expect(isCollectionId("short")).toBe(false)
  })
})
