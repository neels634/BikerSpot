// Turns a picked photo into a JPEG for upload: scaled down, re-encoded (which drops EXIF data such as GPS
// location), and under the bucket's size limit.
import { MAX_PHOTO_BYTES } from './map'

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Couldn’t read that image.'))
    img.src = src
  })
}

export async function toJpeg(source: File | string, maxSide = 1600): Promise<Blob> {
  if (typeof source !== 'string') {
    if (!/^image\/(jpeg|png|webp)$/.test(source.type)) throw new Error('Use a JPEG, PNG or WebP image.')
    if (source.size > 20 * 1024 * 1024) throw new Error('That image is larger than 20 MB.')
  }
  const url = typeof source === 'string' ? source : URL.createObjectURL(source)
  try {
    const img = await load(url)
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * scale)
    c.height = Math.round(img.height * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    for (const q of [0.85, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q))
      if (blob && blob.size <= MAX_PHOTO_BYTES) return blob
    }
    throw new Error('Couldn’t make that photo small enough. Try a different one.')
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(url)
  }
}
