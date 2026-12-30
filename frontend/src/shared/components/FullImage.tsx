import { useEffect } from 'react'
import { X } from 'lucide-react'
import './full-image.css'

export default function FullImage({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className="full-image" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <button type="button" aria-label="Close" autoFocus><X size={24} /></button>
      <img src={src} alt={alt} />
    </div>
  )
}
