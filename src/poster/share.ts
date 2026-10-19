// Getting a finished poster out of the app. Android/iOS app: the file is written to the app's cache and handed to the
// system share sheet (which also offers "Save image"). Browser: the Web Share API when it can share files, otherwise
// a normal download. Every path here is guarded so the web build keeps working without the native plugins.
import { Capacitor } from '@capacitor/core'

export const isNative = () => Capacitor.isNativePlatform()

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Couldn’t create the image. Try again.'))), 'image/png'))
}

const toBase64 = (blob: Blob) => new Promise<string>((ok, fail) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1] ?? '')
  r.onerror = () => fail(new Error('Couldn’t read the image.'))
  r.readAsDataURL(blob)
})

/** Whether "Share" can hand over the image file here (native app, or a browser with file sharing). */
export function canShareFiles() {
  if (isNative()) return true
  try {
    const f = new File([new Blob()], 'poster.png', { type: 'image/png' })
    return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] })
  } catch {
    return false
  }
}

/** Opens the share sheet with the poster. Resolves false when the rider cancels. */
export async function sharePoster(blob: Blob, fileName: string, title: string): Promise<boolean> {
  if (isNative()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const { uri } = await Filesystem.writeFile({ path: fileName, data: await toBase64(blob), directory: Directory.Cache })
    try {
      await Share.share({ title, files: [uri] })
      return true
    } catch (e) {
      if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return false
      throw new Error('Couldn’t open the share sheet. Try again.')
    }
  }
  const file = new File([blob], fileName, { type: 'image/png' })
  try {
    await navigator.share({ files: [file], title })
    return true
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false
    throw new Error('This browser couldn’t share the image. Use Save instead.')
  }
}

/** Browser download. */
export function downloadPoster(blob: Blob, fileName: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
