// Turns a picked image into the small square JPEG data URL stored as the rider's profile photo.
// Re-encoding through a canvas also drops EXIF metadata (location, camera) from the original file.
import { AVATAR_MAX_BYTES } from './fields'

const SIZE = 160

export function makeAvatar(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.reject(new Error('Use a JPEG, PNG or WebP image.'))
  if (file.size > 15 * 1024 * 1024) return Promise.reject(new Error('That image is larger than 15 MB.'))
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      // Centre-crop to a square, then scale down.
      const side = Math.min(img.width, img.height)
      const c = document.createElement('canvas')
      c.width = c.height = SIZE
      const ctx = c.getContext('2d')!
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
      for (const q of [0.82, 0.7, 0.55]) {
        const data = c.toDataURL('image/jpeg', q)
        if (data.length <= AVATAR_MAX_BYTES) return resolve(data)
      }
      reject(new Error('Couldn’t make that photo small enough. Try a different one.'))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Couldn’t read that image.'))
    }
    img.src = url
  })
}
