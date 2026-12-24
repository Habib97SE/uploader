function u16le(value: number) {
  const buffer = Buffer.alloc(2)
  buffer.writeUInt16LE(value)
  return buffer
}

function u32le(value: number) {
  const buffer = Buffer.alloc(4)
  buffer.writeUInt32LE(value)
  return buffer
}

function u16be(value: number) {
  const buffer = Buffer.alloc(2)
  buffer.writeUInt16BE(value)
  return buffer
}

const MINIMAL_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64"
)

export function jpegWithDateTimeOriginal(dateTime: string) {
  const value = Buffer.from(`${dateTime}\0`, "ascii")
  const tiff = Buffer.concat([
    Buffer.from("II"),
    u16le(42),
    u32le(8),
    u16le(1),
    u16le(0x8769),
    u16le(4),
    u32le(1),
    u32le(26),
    u32le(0),
    u16le(1),
    u16le(0x9003),
    u16le(2),
    u32le(value.length),
    u32le(44),
    u32le(0),
    value,
  ])
  const payload = Buffer.concat([Buffer.from("Exif\0\0"), tiff])
  const app1 = Buffer.concat([
    Buffer.from([0xff, 0xe1]),
    u16be(payload.length + 2),
    payload,
  ])

  return Buffer.concat([
    MINIMAL_JPEG.subarray(0, 2),
    app1,
    MINIMAL_JPEG.subarray(2),
  ])
}

export function jpegWithoutExif() {
  return Buffer.from(MINIMAL_JPEG)
}
