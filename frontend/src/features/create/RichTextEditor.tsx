import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Eye, Highlighter,
  Italic, List, ListOrdered, Underline,
} from 'lucide-react'
import EmojiPicker from '../../shared/components/EmojiPicker'
import RichPostText from './RichPostText'
import ColorWheel from './ColorWheel'
import './rich-text.css'

type Props = { value: string; onChange: (value: string) => void; disabled?: boolean }

// Buttons that light up when the text at the cursor already has that style.
const stateful = ['bold', 'italic', 'underline', 'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'insertUnorderedList', 'insertOrderedList']

export default function RichTextEditor({ value, onChange, disabled = false }: Props) {
  const editor = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState(false)

  const [on, setOn] = useState<string[]>([])
  const [wheel, setWheel] = useState(false)
  const selection = useRef<Range | null>(null)

  const readState = () => {
    const picked = window.getSelection()
    if (!picked?.rangeCount || !editor.current?.contains(picked.anchorNode)) return
    selection.current = picked.getRangeAt(0).cloneRange()
    setOn(stateful.filter((name) => document.queryCommandState(name)))
  }
  useEffect(() => {
    document.addEventListener('selectionchange', readState)
    return () => document.removeEventListener('selectionchange', readState)
  }, [])

  useEffect(() => {
    if (!preview && editor.current && editor.current.innerHTML !== value) editor.current.innerHTML = value
  }, [preview, value])

  function command(name: string, argument?: string) {
    editor.current?.focus()
    document.execCommand(name, false, argument)
    if (editor.current) onChange(editor.current.innerHTML)
    readState()
  }

  // Touching the colour wheel can drop the selection, so it is put back first.
  function highlight(color: string) {
    const range = selection.current
    editor.current?.focus()
    if (range) { const picked = window.getSelection(); picked?.removeAllRanges(); picked?.addRange(range) }
    command('hiliteColor', color)
  }

  function changeSize(size: string) {
    command('fontSize', size)
  }

  function handleInput() {
    if (editor.current) onChange(editor.current.innerHTML)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault(); command('bold')
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'i') {
      event.preventDefault(); command('italic')
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'u') {
      event.preventDefault(); command('underline')
    }
  }

  const tool = (label: string, Icon: typeof Bold, name: string) => (
    <button type="button" className={on.includes(name) ? 'rt-tool active' : 'rt-tool'} aria-label={label} aria-pressed={on.includes(name)}
      title={label} disabled={disabled || preview} onMouseDown={(e) => e.preventDefault()} onClick={() => command(name)}>
      <Icon size={17} />
    </button>
  )

  return (
    <section className="rich-editor" aria-label="Text post editor">
      <div className="rt-toolbar" role="toolbar" aria-label="Text formatting">
        {tool('Bold', Bold, 'bold')}
        {tool('Italic', Italic, 'italic')}
        {tool('Underline', Underline, 'underline')}
        <span className="rt-separator" />
        {tool('Align left', AlignLeft, 'justifyLeft')}
        {tool('Align center', AlignCenter, 'justifyCenter')}
        {tool('Align right', AlignRight, 'justifyRight')}
        {tool('Justify', AlignJustify, 'justifyFull')}
        <span className="rt-separator" />
        {tool('Bullet list', List, 'insertUnorderedList')}
        {tool('Numbered list', ListOrdered, 'insertOrderedList')}
        <label className="rt-size-label">
          <span className="sr-only">Text size</span>
          <select aria-label="Text size" disabled={disabled || preview} defaultValue="3"
            onChange={(e) => changeSize(e.target.value)}>
            <option value="2">Small</option><option value="3">Normal</option><option value="5">Large</option>
          </select>
        </label>
        <span className="rt-separator" />
        <button type="button" className={wheel ? 'rt-tool active' : 'rt-tool'} aria-label="Highlight color" title="Highlight color" aria-expanded={wheel}
          disabled={disabled || preview} onMouseDown={(e) => e.preventDefault()} onClick={() => setWheel(!wheel)}>
          <Highlighter size={17} />
        </button>
        <span className="rt-spacer" />
        <button type="button" className={preview ? 'rt-preview active' : 'rt-preview'}
          aria-pressed={preview} onClick={() => setPreview(!preview)}>
          <Eye size={16} /> {preview ? 'Edit' : 'Preview'}
        </button>
      </div>
      {!preview && wheel && <ColorWheel onPick={highlight} onClear={() => highlight('transparent')} />}
      {!preview && <EmojiPicker target={editor} below disabled={disabled} />}
      {preview ? (
        <div className="rt-preview-pane" aria-label="Post preview">
          {value.trim() ? <RichPostText text={value} large /> : <span className="muted">Your post preview will appear here.</span>}
        </div>
      ) : (
        <div ref={editor} className="rt-input" contentEditable={!disabled} suppressContentEditableWarning
          role="textbox" aria-multiline="true" aria-label="Write your post"
          data-placeholder="Write something..." onInput={handleInput} onKeyDown={handleKeyDown}
          // Pasting brings only the words, not another page's hidden styling.
          onPaste={(e) => { e.preventDefault(); command('insertText', e.clipboardData.getData('text/plain')) }}
          />
      )}
      <p className="rt-hint">Select text to format it. Type a #hashtag to make it searchable.</p>
    </section>
  )
}
