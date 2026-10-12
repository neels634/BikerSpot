// "Camera" and "Gallery" buttons that hand back raw photo blobs. Native app: system camera / photo picker.
// Browser: file inputs (on phones, the Camera input opens the camera directly via the `capture` attribute).
import { useRef, useState } from 'react'
import { Camera as CameraIcon, Images, Loader2 } from 'lucide-react'
import { isNativeApp, pickErrorMessage, pickNativePhotos, type PhotoSource } from './pick'

interface Props {
  /** How many more photos may be added right now. */
  max: number
  onPicked: (blobs: Blob[]) => void
  onError: (message: string) => void
  disabled?: boolean
  /** Visual style: compact text buttons for the composer, or regular buttons. */
  variant?: 'link' | 'button'
  cameraLabel?: string
  galleryLabel?: string
}

export function PhotoButtons({ max, onPicked, onError, disabled, variant = 'button', cameraLabel = 'Camera', galleryLabel = 'Gallery' }: Props) {
  const camInput = useRef<HTMLInputElement>(null)
  const galInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<PhotoSource | null>(null)
  const off = disabled || max < 1 || busy !== null

  async function pick(source: PhotoSource) {
    if (off) return
    if (!isNativeApp()) {
      ;(source === 'camera' ? camInput : galInput).current?.click()
      return
    }
    setBusy(source)
    try {
      const blobs = await pickNativePhotos(source, max)
      if (blobs.length) onPicked(blobs)
    } catch (e) {
      const msg = pickErrorMessage(e, source)
      if (msg) onError(msg)
    } finally {
      setBusy(null)
    }
  }

  const fromInput = (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, max)
    if (list.length) onPicked(list)
  }

  const cls = variant === 'link'
    ? 'flex items-center gap-1.5 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40'
    : 'btn btn-ghost'
  return (
    <>
      <button type="button" className={cls} onClick={() => void pick('camera')} disabled={off} aria-label={cameraLabel}>
        {busy === 'camera' ? <Loader2 size={15} className="animate-spin" /> : <CameraIcon size={15} />} {cameraLabel}
      </button>
      <button type="button" className={cls} onClick={() => void pick('gallery')} disabled={off} aria-label={galleryLabel}>
        {busy === 'gallery' ? <Loader2 size={15} className="animate-spin" /> : <Images size={15} />} {galleryLabel}
      </button>
      <input ref={camInput} type="file" accept="image/*" capture="environment" className="hidden" tabIndex={-1} aria-hidden onChange={(e) => { fromInput(e.target.files); e.target.value = '' }} />
      <input ref={galInput} type="file" accept="image/*" multiple={max > 1} className="hidden" tabIndex={-1} aria-hidden onChange={(e) => { fromInput(e.target.files); e.target.value = '' }} />
    </>
  )
}
