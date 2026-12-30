// The strip of Hopomo emoji that floats above a text box, with a button for all of them. It types into that box at the cursor.
// The panel stays inside its parent, so it also works in sheets and dialogs.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { ChevronDown, Grid2x2 } from 'lucide-react'
import { EMOJI } from './emojiSet'
import './emoji-picker.css'

// The owner's choice and order for the strip.
const QUICK = ['beaming', 'rofl', 'joy', 'cool', 'laugh', 'smile', 'eyeroll', 'upside-down', 'unamused', 'adore', 'triumph', 'cry',
  'swearing', 'angry', 'annoyed', 'halo', 'plead', 'crossbones', 'skull']
const byName = new Map(EMOJI)

export default function EmojiPicker({ target, below = false, disabled = false }: { target: RefObject<HTMLElement | null>; below?: boolean; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  // The row fades at whichever edge has more to slide to.
  const [more, setMore] = useState({ start: false, end: false })
  const measure = () => {
    const el = strip.current
    if (!el) return
    const start = el.scrollLeft > 4
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setMore((old) => (old.start === start && old.end === end ? old : { start, end }))
  }
  useEffect(() => {
    const watcher = new ResizeObserver(measure)
    watcher.observe(strip.current!)
    return () => watcher.disconnect()
  }, [])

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

  const key = (name: string, code: number) => (
    <button key={code} type="button" aria-label={name} title={name} disabled={disabled}
      onPointerDown={(e) => e.preventDefault()} onClick={() => insert(code)}>
      {String.fromCodePoint(code)}
    </button>
  )

  return (
    <div ref={root} className="emoji-picker" onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false) } }}>
      <div ref={strip} onScroll={measure} className={['emoji-strip', more.start && 'fade-start', more.end && 'fade-end'].filter(Boolean).join(' ')} role="group" aria-label="Most used emoji" onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY }}>
        {QUICK.map((name) => key(name, byName.get(name)!))}
      </div>
      <button type="button" className="emoji-all" aria-label="All emoji" aria-expanded={open} disabled={disabled}
        onPointerDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={20} /> : <Grid2x2 size={20} />}
      </button>
      {open && !disabled && (
        <div className={below ? 'emoji-panel below' : 'emoji-panel'} role="group" aria-label="All Hopomo emoji">
          {EMOJI.map(([name, code]) => key(name, code))}
        </div>
      )}
    </div>
  )
}
