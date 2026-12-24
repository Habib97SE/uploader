/** @vitest-environment node */
import { describe, expect, test } from "vitest"

import {
  createRecoveryCode,
  hashSecret,
  normalizeRecoveryCode,
  randomId,
  secretsMatch,
  sha256,
  verifySecret,
} from "@/features/auth/server/crypto"

describe("secretsMatch", () => {
  test("accepts identical secrets", () => {
    expect(secretsMatch("setup-secret", "setup-secret")).toBe(true)
  })

  test("rejects different secrets of the same length", () => {
    expect(secretsMatch("setup-secret", "setup-secreu")).toBe(false)
  })

  test("rejects secrets of different lengths without throwing", () => {
    expect(secretsMatch("short", "much-longer-secret")).toBe(false)
  })

  test("treats empty strings as matching each other", () => {
    expect(secretsMatch("", "")).toBe(true)
  })

  test("is case-sensitive", () => {
    expect(secretsMatch("Secret", "secret")).toBe(false)
  })
})

describe("hashSecret and verifySecret", () => {
  test("verifies a recovery code against its stored hash", () => {
    const code = "ABCD2345EFGH"
    const stored = hashSecret(code)

    expect(stored).toMatch(/^[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/)
    expect(verifySecret(code, stored)).toBe(true)
  })

  test("rejects the wrong recovery code", () => {
    const stored = hashSecret("ABCD2345EFGH")
    expect(verifySecret("ABCD2345EFGX", stored)).toBe(false)
  })

  test("uses a unique salt so the same code hashes differently", () => {
    const first = hashSecret("ABCD2345EFGH")
    const second = hashSecret("ABCD2345EFGH")

    expect(first).not.toBe(second)
    expect(verifySecret("ABCD2345EFGH", first)).toBe(true)
    expect(verifySecret("ABCD2345EFGH", second)).toBe(true)
  })

  test("rejects malformed stored hashes", () => {
    expect(verifySecret("ABCD2345EFGH", "")).toBe(false)
    expect(verifySecret("ABCD2345EFGH", "no-separator")).toBe(false)
    expect(verifySecret("ABCD2345EFGH", ":missing-salt")).toBe(false)
    expect(verifySecret("ABCD2345EFGH", "missing-hash:")).toBe(false)
  })

  test("rejects a stored hash that was tampered with", () => {
    const stored = hashSecret("ABCD2345EFGH")
    const [salt, hash] = stored.split(":")
    const bytes = Buffer.from(hash ?? "", "base64url")
    bytes[0] ^= 0xff
    const tampered = `${salt}:${bytes.toString("base64url")}`

    expect(tampered).not.toBe(stored)
    expect(verifySecret("ABCD2345EFGH", tampered)).toBe(false)
  })
})

describe("normalizeRecoveryCode", () => {
  test("uppercases and strips punctuation so typed codes still match", () => {
    expect(normalizeRecoveryCode("abcd-2345-efgh")).toBe("ABCD2345EFGH")
    expect(normalizeRecoveryCode(" abcd 2345 efgh ")).toBe("ABCD2345EFGH")
    expect(normalizeRecoveryCode("ABCD_2345_EFGH")).toBe("ABCD2345EFGH")
  })

  test("keeps only letters and digits", () => {
    expect(normalizeRecoveryCode("!!ab12??")).toBe("AB12")
    expect(normalizeRecoveryCode("")).toBe("")
  })

  test("normalized hyphenated codes verify against the stored recovery hash", () => {
    const issued = "WXYZ-2345-HJKM"
    const stored = hashSecret(normalizeRecoveryCode(issued))

    expect(verifySecret(normalizeRecoveryCode("wxyz 2345 hjkm"), stored)).toBe(
      true
    )
    expect(verifySecret(normalizeRecoveryCode("WXYZ-2345-HJKN"), stored)).toBe(
      false
    )
  })
})

describe("createRecoveryCode", () => {
  test("issues a grouped Crockford-style code without ambiguous characters", () => {
    const code = createRecoveryCode()

    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    expect(normalizeRecoveryCode(code)).toHaveLength(12)
  })

  test("issues unique codes", () => {
    const codes = new Set(Array.from({ length: 20 }, () => createRecoveryCode()))
    expect(codes.size).toBe(20)
  })
})

describe("sha256 and randomId", () => {
  test("hashes the same input to a stable hex digest", () => {
    expect(sha256("gallery")).toBe(sha256("gallery"))
    expect(sha256("gallery")).toMatch(/^[a-f0-9]{64}$/)
    expect(sha256("gallery")).not.toBe(sha256("Gallery"))
  })

  test("creates url-safe random ids", () => {
    const id = randomId(16)
    expect(id).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(randomId(16)).not.toBe(id)
  })
})
