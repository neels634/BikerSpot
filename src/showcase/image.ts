// Turns a picked photo (or a data URL saved on the device before photos moved to the backend) into a JPEG for
// upload. Uses the shared pipeline in media/image.ts: scaled down, rotated upright, re-encoded (which drops EXIF data
// such as GPS location) and under the bucket's size limit.
import { prepareImage } from '../media/image'
import { checkPhotoFile, PHOTO_MAX_SIDE } from '../media/paths'

export async function toJpeg(source: Blob | string, maxSide = PHOTO_MAX_SIDE): Promise<Blob> {
  if (typeof source !== 'string') {
    const bad = checkPhotoFile(source)
    if (bad) throw new Error(bad)
  }
  const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source
  return prepareImage(blob, { maxSide })
}
