const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tif?f)$/i
const VIDEO_EXTENSION = /\.(mov|mp4|m4v|webm)$/i

// An allowlist, not "image/*": SVG is an image type that can run script when
// opened from this origin.
const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
  "image/bmp",
  "image/x-ms-bmp",
  "image/tiff",
  "image/dng",
  "image/x-adobe-dng",
])
const VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
  "video/mpeg",
  "video/3gpp",
  "video/3gpp2",
])

// Types that say nothing about the file, so the extension decides.
const UNKNOWN_TYPES = new Set(["", "b2/x-auto", "application/octet-stream"])

function baseType(contentType: string) {
  return contentType.split(";")[0].trim().toLowerCase()
}

function matches(
  fileName: string,
  contentType: string,
  types: Set<string>,
  extension: RegExp
) {
  const type = baseType(contentType)
  return UNKNOWN_TYPES.has(type) ? extension.test(fileName) : types.has(type)
}

export function isImageMedia(fileName: string, contentType: string) {
  return matches(fileName, contentType, IMAGE_TYPES, IMAGE_EXTENSION)
}

export function isVideoMedia(fileName: string, contentType: string) {
  return matches(fileName, contentType, VIDEO_TYPES, VIDEO_EXTENSION)
}

export function isMedia(fileName: string, contentType: string) {
  return (
    isImageMedia(fileName, contentType) || isVideoMedia(fileName, contentType)
  )
}

/** Whether a stored file may be displayed in the browser from this origin. */
export function isInlineSafeType(contentType: string) {
  const type = baseType(contentType)
  return IMAGE_TYPES.has(type) || VIDEO_TYPES.has(type)
}
