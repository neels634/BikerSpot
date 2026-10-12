// Turns a picked photo into an upload-ready JPEG in the browser/app: fixes rotation, scales it down and re-encodes it.
// Re-encoding through a canvas drops all EXIF metadata, including the GPS position phones store in photos, so a
// rider's home location never leaks through a shared picture.
import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE, checkPhotoFile, fitWithin } from './paths'

async function decode(blob: Blob): Promise<{ img: CanvasImageSource; w: number; h: number; done: () => void }> {
  // createImageBitmap honours EXIF orientation with imageOrientation 'from-image' (phone photos taken sideways).
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' })
      return { img: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close() }
    } catch {
      /* fall back to <img>, e.g. formats only the image element understands */
    }
  }
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('Couldn’t read that photo. Try a JPEG or PNG.')
  }
}

const toBlob = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/jpeg', q))

/** Shrinks to at most `maxSide` px (and optionally centre-crops to a square) and returns a JPEG under `maxBytes`. */
export async function prepareImage(blob: Blob, opts: { maxSide?: number; maxBytes?: number; square?: boolean } = {}): Promise<Blob> {
  const problem = checkPhotoFile(blob)
  if (problem) throw new Error(problem)
  const maxSide = opts.maxSide ?? PHOTO_MAX_SIDE
  const maxBytes = opts.maxBytes ?? PHOTO_MAX_BYTES
  const src = await decode(blob)
  try {
    const side = Math.min(src.w, src.h)
    const sx = opts.square ? (src.w - side) / 2 : 0
    const sy = opts.square ? (src.h - side) / 2 : 0
    const sw = opts.square ? side : src.w
    const sh = opts.square ? side : src.h
    for (const scale of [1, 0.75, 0.5]) {
      const { w, h } = fitWithin(sw, sh, Math.round(maxSide * scale))
      if (!w || !h) throw new Error('That photo is empty.')
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')
      if (!ctx) throw new Error('Your device couldn’t process the photo.')
      ctx.fillStyle = '#fff' // transparent PNGs get a white background instead of black
      ctx.fillRect(0, 0, w, h)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(src.img, sx, sy, sw, sh, 0, 0, w, h)
      for (const q of [0.85, 0.75, 0.65]) {
        const out = await toBlob(c, q)
        if (out && out.size <= maxBytes) return out
      }
    }
    throw new Error('Couldn’t make that photo small enough. Try a different one.')
  } finally {
    src.done()
  }
}

/** Small preview URL for a prepared photo (remember to revoke it). */
export const previewUrl = (b: Blob) => URL.createObjectURL(b)
