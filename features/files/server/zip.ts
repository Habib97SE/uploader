import "server-only"

import { crc32 } from "node:zlib"

import { uniqueZipEntryNames } from "@/features/files/lib/zip"

const LOCAL_FILE_HEADER = 0x04034b50
const DATA_DESCRIPTOR = 0x08074b50
const CENTRAL_DIRECTORY = 0x02014b50
const ZIP64_EOCD = 0x06064b50
const ZIP64_LOCATOR = 0x07064b50
const EOCD = 0x06054b50
const ZIP64_EXTRA = 0x0001
const UTF8_AND_DESCRIPTOR = 0x0808
const VERSION_ZIP64 = 45
const ZIP64_MARKER_32 = 0xffffffff
const ZIP64_MARKER_16 = 0xffff

type ZipEntry = {
  name: string
  open: () => Promise<Response>
}

type WrittenEntry = {
  nameBytes: Uint8Array
  crc: number
  size: number
  offset: number
  time: number
  date: number
}

function dosDateTime(date = new Date()) {
  return {
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      (date.getSeconds() >> 1),
    date:
      ((date.getFullYear() - 1980) << 9) |
      ((date.getMonth() + 1) << 5) |
      date.getDate(),
  }
}

function bytes(size: number) {
  return new Uint8Array(size)
}

function writeU16(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value, true)
}

function writeU32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value >>> 0, true)
}

function writeU64(view: DataView, offset: number, value: number) {
  view.setBigUint64(offset, BigInt(value), true)
}

function encodeName(name: string) {
  return new TextEncoder().encode(name)
}

function zip64Extra(uncompressed: number, compressed: number, offset?: number) {
  const extra = bytes(offset === undefined ? 20 : 28)
  const view = new DataView(extra.buffer)
  writeU16(view, 0, ZIP64_EXTRA)
  writeU16(view, 2, offset === undefined ? 16 : 24)
  writeU64(view, 4, uncompressed)
  writeU64(view, 12, compressed)
  if (offset !== undefined) writeU64(view, 20, offset)
  return extra
}

function localHeader(entry: {
  nameBytes: Uint8Array
  time: number
  date: number
}) {
  const extra = zip64Extra(0, 0)
  const header = bytes(30 + entry.nameBytes.byteLength + extra.byteLength)
  const view = new DataView(header.buffer)
  writeU32(view, 0, LOCAL_FILE_HEADER)
  writeU16(view, 4, VERSION_ZIP64)
  writeU16(view, 6, UTF8_AND_DESCRIPTOR)
  writeU16(view, 8, 0)
  writeU16(view, 10, entry.time)
  writeU16(view, 12, entry.date)
  writeU32(view, 14, 0)
  writeU32(view, 18, ZIP64_MARKER_32)
  writeU32(view, 22, ZIP64_MARKER_32)
  writeU16(view, 26, entry.nameBytes.byteLength)
  writeU16(view, 28, extra.byteLength)
  header.set(entry.nameBytes, 30)
  header.set(extra, 30 + entry.nameBytes.byteLength)
  return header
}

function dataDescriptor(crc: number, size: number) {
  const descriptor = bytes(24)
  const view = new DataView(descriptor.buffer)
  writeU32(view, 0, DATA_DESCRIPTOR)
  writeU32(view, 4, crc)
  writeU64(view, 8, size)
  writeU64(view, 16, size)
  return descriptor
}

function centralHeader(entry: WrittenEntry) {
  const extra = zip64Extra(entry.size, entry.size, entry.offset)
  const header = bytes(46 + entry.nameBytes.byteLength + extra.byteLength)
  const view = new DataView(header.buffer)
  writeU32(view, 0, CENTRAL_DIRECTORY)
  writeU16(view, 4, VERSION_ZIP64)
  writeU16(view, 6, VERSION_ZIP64)
  writeU16(view, 8, UTF8_AND_DESCRIPTOR)
  writeU16(view, 10, 0)
  writeU16(view, 12, entry.time)
  writeU16(view, 14, entry.date)
  writeU32(view, 16, entry.crc)
  writeU32(view, 20, ZIP64_MARKER_32)
  writeU32(view, 24, ZIP64_MARKER_32)
  writeU16(view, 28, entry.nameBytes.byteLength)
  writeU16(view, 30, extra.byteLength)
  writeU16(view, 32, 0)
  writeU16(view, 34, 0)
  writeU16(view, 36, 0)
  writeU32(view, 38, 0)
  writeU32(view, 42, ZIP64_MARKER_32)
  header.set(entry.nameBytes, 46)
  header.set(extra, 46 + entry.nameBytes.byteLength)
  return header
}

function zip64End(entryCount: number, centralSize: number, centralOffset: number) {
  const record = bytes(56)
  const view = new DataView(record.buffer)
  writeU32(view, 0, ZIP64_EOCD)
  writeU64(view, 4, 44)
  writeU16(view, 12, VERSION_ZIP64)
  writeU16(view, 14, VERSION_ZIP64)
  writeU32(view, 16, 0)
  writeU32(view, 20, 0)
  writeU64(view, 24, entryCount)
  writeU64(view, 32, entryCount)
  writeU64(view, 40, centralSize)
  writeU64(view, 48, centralOffset)
  return record
}

function zip64Locator(offset: number) {
  const locator = bytes(20)
  const view = new DataView(locator.buffer)
  writeU32(view, 0, ZIP64_LOCATOR)
  writeU32(view, 4, 0)
  writeU64(view, 8, offset)
  writeU32(view, 16, 1)
  return locator
}

function endOfCentralDirectory() {
  const end = bytes(22)
  const view = new DataView(end.buffer)
  writeU32(view, 0, EOCD)
  writeU16(view, 4, 0)
  writeU16(view, 6, 0)
  writeU16(view, 8, ZIP64_MARKER_16)
  writeU16(view, 10, ZIP64_MARKER_16)
  writeU32(view, 12, ZIP64_MARKER_32)
  writeU32(view, 16, ZIP64_MARKER_32)
  writeU16(view, 20, 0)
  return end
}

async function* readBody(response: Response) {
  if (!response.body) {
    yield new Uint8Array(await response.arrayBuffer())
    return
  }

  const reader = response.body.getReader()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return
      if (value) yield value
    }
  } finally {
    reader.releaseLock()
  }
}

export async function* zipStoredFiles(entries: ZipEntry[]) {
  const names = uniqueZipEntryNames(entries.map((entry) => entry.name))
  const written: WrittenEntry[] = []
  let offset = 0
  const stamp = dosDateTime()

  for (const [index, entry] of entries.entries()) {
    const nameBytes = encodeName(names[index] ?? "download")
    const header = localHeader({ nameBytes, ...stamp })
    yield header
    offset += header.byteLength

    const response = await entry.open()
    if (response.status !== 200 && response.status !== 206) {
      throw new Error("Could not open that file")
    }

    let crc = 0
    let size = 0
    for await (const chunk of readBody(response)) {
      crc = crc32(chunk, crc)
      size += chunk.byteLength
      offset += chunk.byteLength
      yield chunk
    }

    const descriptor = dataDescriptor(crc >>> 0, size)
    yield descriptor
    offset += descriptor.byteLength
    written.push({
      nameBytes,
      crc: crc >>> 0,
      size,
      offset: offset - header.byteLength - size - descriptor.byteLength,
      ...stamp,
    })
  }

  const centralOffset = offset
  let centralSize = 0
  for (const entry of written) {
    const header = centralHeader(entry)
    yield header
    centralSize += header.byteLength
    offset += header.byteLength
  }

  const zip64 = zip64End(written.length, centralSize, centralOffset)
  yield zip64
  yield zip64Locator(offset)
  yield endOfCentralDirectory()
}

export function zipDownloadStream(entries: ZipEntry[]) {
  const iterator = zipStoredFiles(entries)
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await iterator.next()
        if (done) {
          controller.close()
          return
        }
        controller.enqueue(value)
      } catch (error) {
        controller.error(error)
      }
    },
    async cancel() {
      await iterator.return(undefined)
    },
  })
}
