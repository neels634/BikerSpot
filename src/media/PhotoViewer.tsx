// Full-size photo viewer used by post photos and garage bike photos: Previous/Next (also ← → keys), plus optional
// actions for the photo being shown (e.g. "Make cover", "Delete").
import { useEffect, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Modal } from '../components/ui'

export function PhotoViewer({ urls, index, onIndex, onClose, alt, actions }: {
  urls: string[]
  index: number
  onIndex: (i: number) => void
  onClose: () => void
  /** Alt text for photo i (0-based). */
  alt: (i: number) => string
  /** Extra buttons for the photo being shown. */
  actions?: ReactNode
}) {
  const n = urls.length
  const i = Math.min(Math.max(index, 0), Math.max(n - 1, 0))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && i > 0) onIndex(i - 1)
      if (e.key === 'ArrowRight' && i < n - 1) onIndex(i + 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [i, n, onIndex])
  if (!n) return null
  return (
    <Modal title={n > 1 ? `Photo ${i + 1} of ${n}` : 'Photo'} onClose={onClose} wide>
      <img src={urls[i]} alt={alt(i)} className="max-h-[70vh] w-full rounded-lg bg-surface-2 object-contain" />
      {(n > 1 || actions) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {n > 1 && <button className="btn btn-ghost" disabled={i === 0} onClick={() => onIndex(i - 1)} aria-label="Previous photo"><ChevronLeft size={15} /> Previous</button>}
          <div className="flex flex-1 flex-wrap justify-center gap-2">{actions}</div>
          {n > 1 && <button className="btn btn-ghost" disabled={i === n - 1} onClick={() => onIndex(i + 1)} aria-label="Next photo">Next <ChevronRight size={15} /></button>}
        </div>
      )}
    </Modal>
  )
}
