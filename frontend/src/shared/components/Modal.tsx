import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useOverlayLock } from '../hooks/useOverlayLock'
import './modal.css'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'full'
}

export default function Modal({ title, onClose, children, size = 'md' }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedOnBackdrop = useRef(false) // a drag that starts inside the dialog must not close it when released outside
  useOverlayLock()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog ref={ref} className={`modal modal-${size}`} aria-label={title}
      onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose() }}
      onPointerDown={(e) => { pressedOnBackdrop.current = e.target === e.currentTarget }}
      onClick={(e) => { if (e.target === e.currentTarget && pressedOnBackdrop.current) onClose() }}>
      <div className="modal-body">
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}