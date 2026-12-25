const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tif?f)$/i
const VIDEO_EXTENSION = /\.(mov|mp4|m4v|webm)$/i
const MEDIA_EXTENSION =
  /\.(jpe?g|png|gif|webp|heic|heif|bmp|tif?f|mov|mp4|m4v|webm)$/i

export function isImageMedia(fileName: string, contentType: string) {
  return contentType.startsWith("image/") || IMAGE_EXTENSION.test(fileName)
}

export function isVideoMedia(fileName: string, contentType: string) {
  return contentType.startsWith("video/") || VIDEO_EXTENSION.test(fileName)
}

export function isMedia(fileName: string, contentType: string) {
  return (
    isImageMedia(fileName, contentType) ||
    isVideoMedia(fileName, contentType) ||
    MEDIA_EXTENSION.test(fileName)
  )
}
