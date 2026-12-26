// The Hopomo emoji button beside a text box. It types into that box at the cursor.
// The panel stays inside its parent, so it also works in sheets and dialogs.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { EMOJI } from './emojiSet'
import './emoji-picker.css'

export default function EmojiPicker({ target, below = false, disabled = false }: { target: RefObject<HTMLElement | null>; below?: boolean; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node) && e.target !== target.current) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, target])

  function insert(code: number) {
    const field = target.current
    if (!field) return
    if (document.activeElement !== field) {
      field.focus()
      if (field.isContentEditable) {
        window.getSelection()?.selectAllChildren(field)
        window.getSelection()?.collapseToEnd()
      }
    }
    // Works for inputs and the post editor alike, keeps undo and the length limit.
    document.execCommand('insertText', false, String.fromCodePoint(code))
  }

  return (
    <span ref={root} className="emoji-picker" onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false) } }}>
      <button type="button" className="icon-button" aria-label="Hopomo emoji" aria-expanded={open} disabled={disabled}
        onPointerDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        <span className="emoji-glyph" aria-hidden="true">{String.fromCodePoint(EMOJI[0][1])}</span>
      </button>
      {open && !disabled && (
        <span className={below ? 'emoji-panel below' : 'emoji-panel'} role="group" aria-label="Hopomo emoji">
          {EMOJI.map(([name, code]) => (
            <button key={code} type="button" aria-label={name} title={name} onPointerDown={(e) => e.preventDefault()} onClick={() => insert(code)}>
              {String.fromCodePoint(code)}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}
