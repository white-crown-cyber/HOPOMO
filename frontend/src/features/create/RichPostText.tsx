import { createElement, Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import EmojiText from '../../shared/components/EmojiText'

const allowed = new Set(['P', 'DIV', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'SPAN', 'MARK', 'FONT'])
const alignments = new Set(['left', 'center', 'right', 'justify'])
const highlightColors = new Set(['#fff2a8', '#c9f2df', '#d9e6ff', '#f4d7ff', 'rgb(255, 242, 168)', 'rgb(201, 242, 223)', 'rgb(217, 230, 255)', 'rgb(244, 215, 255)'])
const sizes: Record<string, string> = { '2': 'small', '3': 'normal', '5': 'large' }

// Words with #hashtags turned into search links. Never reads the text as HTML.
export function hashtagParts(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  const pattern = /#[\p{L}\p{N}_]+/gu
  let cursor = 0
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > cursor) parts.push(<EmojiText key={`t${cursor}`} text={text.slice(cursor, index)} />)
    const tag = match[0]
    parts.push(<Link className="rt-hashtag" key={`${index}-${tag}`} to={`/search?q=${encodeURIComponent(tag)}`}>{tag}</Link>)
    cursor = index + tag.length
  }
  if (cursor < text.length) parts.push(<EmojiText key={`t${cursor}`} text={text.slice(cursor)} />)
  return parts
}

function renderNode(node: Node, key: string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return <Fragment key={key}>{hashtagParts(node.textContent ?? '')}</Fragment>
  if (node.nodeType !== Node.ELEMENT_NODE) return null
  const element = node as HTMLElement
  const tag = element.tagName
  if (!allowed.has(tag)) return Array.from(element.childNodes).map((child, i) => renderNode(child, `${key}-${i}`))
  const children = Array.from(element.childNodes).map((child, i) => renderNode(child, `${key}-${i}`))
  const style: Record<string, string> = {}
  const align = element.style.textAlign
  if (alignments.has(align)) style.textAlign = align
  const background = element.style.backgroundColor
  if (highlightColors.has(background.toLowerCase())) style.backgroundColor = background
  const fontSize = tag === 'FONT' ? sizes[element.getAttribute('size') ?? ''] : ''
  if (fontSize) style.fontSize = fontSize === 'small' ? '0.875em' : fontSize === 'large' ? '1.25em' : '1em'
  const normalized = tag === 'B' ? 'strong' : tag === 'I' ? 'em' : tag === 'FONT' ? 'span' : tag.toLowerCase()
  return createElement(normalized, { key, ...(Object.keys(style).length ? { style } : {}) }, ...children)
}

export default function RichPostText({ text, large = false }: { text: string; large?: boolean }) {
  if (typeof DOMParser === 'undefined') return <p className={large ? 'post-text large' : 'post-text'}>{text.replace(/<[^>]*>/g, '')}</p>
  const doc = new DOMParser().parseFromString(text, 'text/html')
  return <div className={large ? 'post-text large rich-post-text' : 'post-text rich-post-text'}>{Array.from(doc.body.childNodes).map((node, i) => renderNode(node, String(i)))}</div>
}
