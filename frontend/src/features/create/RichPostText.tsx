import { createElement, Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { linkParts } from '../../shared/components/Links'

const allowed = new Set(['P', 'DIV', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'SPAN', 'MARK', 'FONT'])
const alignments = new Set(['left', 'center', 'right', 'justify'])
// Only light colours, so the dark words on them can always be read.
function isLightColor(value: string) {
  const parts = /^rgb\((\d{1,3}), ?(\d{1,3}), ?(\d{1,3})\)$/.exec(value)
  if (!parts) return false
  const [r, g, b] = parts.slice(1).map((n) => { const c = Number(n) / 255; return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18
}
const sizes: Record<string, string> = { '2': 'small', '3': 'normal', '5': 'large' }

// Words with #hashtags turned into search links. Never reads the text as HTML.
export function hashtagParts(text: string): ReactNode[] {
  return linkParts(text, tagsIn)
}

function tagsIn(text: string, at: string): ReactNode[] {
  const parts: ReactNode[] = []
  const pattern = /#[\p{L}\p{N}_]+/gu
  let cursor = 0
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > cursor) parts.push(text.slice(cursor, index))
    const tag = match[0]
    parts.push(<Link className="rt-hashtag" key={`${at}-${index}-${tag}`} to={`/search?q=${encodeURIComponent(tag)}`}>{tag}</Link>)
    cursor = index + tag.length
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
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
  if (isLightColor(background)) style.backgroundColor = background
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
