import { describe, expect, test } from "vitest"

import {
  digitsOnlySharePin,
  isSharePin,
  normalizeSharePin,
  requireOptionalSharePin,
} from "@/features/shares/lib/pin"

describe("share PIN", () => {
  test("accepts 4 to 8 digits and treats a blank value as optional", () => {
    expect(isSharePin("1234")).toBe(true)
    expect(isSharePin("12345678")).toBe(true)
    expect(requireOptionalSharePin("")).toBeNull()
    expect(requireOptionalSharePin(null)).toBeNull()
    expect(requireOptionalSharePin(" 2468 ")).toBe("2468")
  })

  test("rejects short, long, or non-digit PINs", () => {
    expect(isSharePin("123")).toBe(false)
    expect(isSharePin("123456789")).toBe(false)
    expect(isSharePin("12ab")).toBe(false)
    expect(() => requireOptionalSharePin("12")).toThrow("PIN must be 4 to 8 digits")
    expect(normalizeSharePin(2468)).toBe("2468")
    expect(digitsOnlySharePin("24a68b901")).toBe("2468901")
  })
})
