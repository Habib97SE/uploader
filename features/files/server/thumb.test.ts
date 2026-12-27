/** @vitest-environment node */
import { describe, expect, test } from "vitest"

import { makeJpegThumb, THUMB_MAX_EDGE } from "@/features/files/server/thumb"

const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64"
)

describe("makeJpegThumb", () => {
  test("returns a JPEG no larger than the thumbnail edge", async () => {
    const thumb = await makeJpegThumb(JPEG)
    expect(thumb.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]))

    const sharp = (await import("sharp")).default
    const meta = await sharp(thumb).metadata()
    expect(meta.format).toBe("jpeg")
    expect(meta.width).toBeLessThanOrEqual(THUMB_MAX_EDGE)
    expect(meta.height).toBeLessThanOrEqual(THUMB_MAX_EDGE)
  })
})
