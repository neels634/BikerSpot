// Getting photos from the rider's camera or gallery.
// In the Android/iOS app this uses @capacitor/camera (system camera and photo picker; the OS asks for permission the
// first time). In a browser the PhotoButtons component uses file inputs instead, so this module is native-only.
import { Capacitor } from '@capacitor/core'
import { Camera, CameraDirection, EncodingType, MediaTypeSelection, type MediaResult } from '@capacitor/camera'
import { PHOTO_MAX_SIDE } from './paths'

export type PhotoSource = 'camera' | 'gallery'
export const isNativeApp = () => Capacitor.isNativePlatform()

const common = { quality: 85, targetWidth: PHOTO_MAX_SIDE, targetHeight: PHOTO_MAX_SIDE, correctOrientation: true, includeMetadata: false, editable: 'no' as const }

async function toBlob(r: MediaResult): Promise<Blob | null> {
  const src = r.webPath ?? (r.uri ? Capacitor.convertFileSrc(r.uri) : null)
  if (!src) return null
  const res = await fetch(src)
  return res.ok ? res.blob() : null
}

/** Rider-facing message for a camera/gallery failure, or null when the rider simply cancelled. */
export function pickErrorMessage(e: unknown, source: PhotoSource): string | null {
  const m = e instanceof Error ? e.message : String(e ?? '')
  if (/cancel/i.test(m)) return null
  if (/denied|permission|not authori[sz]ed|access/i.test(m)) {
    return source === 'camera'
      ? 'Camera access is turned off for BikerSpot. Allow it in your phone’s Settings → Apps → BikerSpot → Permissions.'
      : 'Photo access is turned off for BikerSpot. Allow it in your phone’s Settings → Apps → BikerSpot → Permissions.'
  }
  if (/no camera|camera is not available|unavailable/i.test(m)) return 'This device has no camera available.'
  return source === 'camera' ? 'Couldn’t open the camera. Try again.' : 'Couldn’t open your photos. Try again.'
}

/** Native app only: take one photo, or choose up to `max` from the gallery. Returns [] if the rider cancels. */
export async function pickNativePhotos(source: PhotoSource, max: number): Promise<Blob[]> {
  if (max < 1) return []
  const results = source === 'camera'
    ? [await Camera.takePhoto({ ...common, encodingType: EncodingType.JPEG, saveToGallery: false, cameraDirection: CameraDirection.Rear })]
    : (await Camera.chooseFromGallery({ ...common, mediaType: MediaTypeSelection.Photo, allowMultipleSelection: max > 1, limit: max })).results
  const blobs = await Promise.all(results.slice(0, max).map(toBlob))
  return blobs.filter((b): b is Blob => !!b)
}
