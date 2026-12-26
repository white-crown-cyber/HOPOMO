import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Eye, Highlighter,
  Italic, List, ListOrdered, Underline,
} from 'lucide-react'
import EmojiPicker from '../../shared/components/EmojiPicker'
import RichPostText from './RichPostText'
import './rich-text.css'

type Props = { value: string; onChange: (value: string) => void; disabled?: boolean }

const highlights = ['#fff2a8', '#c9f2df', '#d9e6ff', '#f4d7ff']

export default function RichTextEditor({ value, onChange, disabled = false }: Props) {
  const editor = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    if (!preview && editor.current && editor.current.innerHTML !== value) editor.current.innerHTML = value
  }, [preview, value])

  function command(name: string, argument?: string) {
    editor.current?.focus()
    document.execCommand(name, false, argument)
    if (editor.current) onChange(editor.current.innerHTML)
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

  const tool = (label: string, Icon: typeof Bold, action: () => void, active?: boolean) => (
    <button type="button" className={active ? 'rt-tool active' : 'rt-tool'} aria-label={label}
      title={label} disabled={disabled || preview} onMouseDown={(e) => e.preventDefault()} onClick={action}>
      <Icon size={17} />
    </button>
  )

  return (
    <section className="rich-editor" aria-label="Text post editor">
      <div className="rt-toolbar" role="toolbar" aria-label="Text formatting">
        {tool('Bold', Bold, () => command('bold'))}
        {tool('Italic', Italic, () => command('italic'))}
        {tool('Underline', Underline, () => command('underline'))}
        <span className="rt-separator" />
        {tool('Align left', AlignLeft, () => command('justifyLeft'))}
        {tool('Align center', AlignCenter, () => command('justifyCenter'))}
        {tool('Align right', AlignRight, () => command('justifyRight'))}
        {tool('Justify', AlignJustify, () => command('justifyFull'))}
        <span className="rt-separator" />
        {tool('Bullet list', List, () => command('insertUnorderedList'))}
        {tool('Numbered list', ListOrdered, () => command('insertOrderedList'))}
        <label className="rt-size-label">
          <span className="sr-only">Text size</span>
          <select aria-label="Text size" disabled={disabled || preview} defaultValue="3"
            onChange={(e) => changeSize(e.target.value)}>
            <option value="2">Small</option><option value="3">Normal</option><option value="5">Large</option>
          </select>
        </label>
        <span className="rt-separator" />
        <div className="rt-highlight" aria-label="Highlight color">
          <Highlighter size={17} />
          {highlights.map((color) => <button key={color} type="button" aria-label={`Highlight ${color}`}
            title="Highlight selected text" disabled={disabled || preview}
            style={{ backgroundColor: color }} onMouseDown={(e) => e.preventDefault()}
            onClick={() => command('hiliteColor', color)} />)}
        </div>
        <span className="rt-spacer" />
        <button type="button" className={preview ? 'rt-preview active' : 'rt-preview'}
          aria-pressed={preview} onClick={() => setPreview(!preview)}>
          <Eye size={16} /> {preview ? 'Edit' : 'Preview'}
        </button>
      </div>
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
      <p className="rt-hint">Select text to format it. Type #hashtag to make it searchable.</p>
    </section>
  )
}
