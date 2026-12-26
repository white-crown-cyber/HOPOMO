import { useState, type ReactNode } from 'react'
import './emoji-text.css'

// Pin the upstream revision so the artwork cannot silently change between deploys.
const NOTO_EMOJI_BASE =
  'https://cdn.jsdelivr.net/gh/googlefonts/noto-emoji@3f09871afd5de7289104b2feb6192f5c196af32a/2D/svg/'

const EMOJI_PATTERN =
  /(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F)?(?:\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F)?(?:\p{Emoji_Modifier})?)*)/gu

function emojiAssetUrl(emoji: string): string | null {
  // Noto's SVG directory does not contain country-flag pairs; keep those native.
  if (/^\p{Regional_Indicator}{2}$/u.test(emoji)) return null

  const codepoints = Array.from(emoji, (character) => character.codePointAt(0)!.toString(16))
    .filter((codepoint) => codepoint !== 'fe0f')
  if (codepoints.length === 0) return null

  return `${NOTO_EMOJI_BASE}emoji_u${codepoints.join('_')}.svg`
}

function EmojiGlyph({ emoji }: { emoji: string }) {
  const [failed, setFailed] = useState(false)
  const src = emojiAssetUrl(emoji)

  if (!src || failed) {
    return <span className="hopomo-emoji-fallback">{emoji}</span>
  }

  return (
    <span className="hopomo-emoji" role="img" aria-label={emoji}>
      <span className="hopomo-emoji-source" aria-hidden="true">{emoji}</span>
      <img
        className="hopomo-emoji-art"
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
      />
    </span>
  )
}

/**
 * Renders supported Unicode emoji with Google's Noto Emoji artwork.
 * The original text remains the source of truth; unsupported sequences fall
 * back to the platform emoji so no message content is lost.
 */
export default function EmojiText({ text, className }: { text: string; className?: string }) {
  const parts: ReactNode[] = []
  let cursor = 0
  let index = 0

  for (const match of text.matchAll(EMOJI_PATTERN)) {
    const emoji = match[0]
    const start = match.index ?? 0

    if (start > cursor) parts.push(text.slice(cursor, start))
    parts.push(<EmojiGlyph key={`emoji-${index++}`} emoji={emoji} />)
    cursor = start + emoji.length
  }

  if (cursor === 0) return <>{text}</>
  if (cursor < text.length) parts.push(text.slice(cursor))

  return <span className={['emoji-text', className].filter(Boolean).join(' ')}>{parts}</span>
}
