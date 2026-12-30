// One message. Hold it (or right-click, or press its time) for reactions and actions.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Ban, Check, FileText, Forward, Star } from 'lucide-react'
import VoicePlayer from './VoicePlayer'
import { PlayIcon } from '../../shared/icons/icons'
import { usePosts, useUsers } from '../../shared/store/appStore'
import Avatar from '../../shared/components/Avatar'
import { loadPost } from '../../shared/services/sync'
import type { Message, User } from '../../shared/types/models'
import { plainText } from '../../shared/utils/plainText'

export const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

// The same person always gets the same colour in a Crew.
export const tone = (id: string) => `tone-${[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 6}`

// Links open in a new tab; @names stand out.
function Words({ text }: { text: string }) {
  return (
    <p>
      {text.split(/(https?:\/\/[^\s]+|(?<![\w.])@[a-z0-9._]{2,30})/gi).map((part, i) =>
        /^https?:\/\//i.test(part) ? <a key={i} href={part} target="_blank" rel="noreferrer noopener">{part}</a>
          : part.startsWith('@') && i % 2 ? <span key={i} className="mention">{part}</span> : <Fragment key={i}>{part}</Fragment>)}
    </p>
  )
}

function SharedPost({ postId }: { postId: string }) {
  const post = usePosts().find((p) => p.id === postId)
  const author = useUsers().find((u) => u.id === post?.authorId)
  useEffect(() => { if (!post) void loadPost(postId).catch(() => {}) }, [post, postId])
  const picture = post?.kind === 'photo' ? post.media : post?.poster
  const words = plainText(post?.text ?? '')
  return (
    <Link className="shared-post" to={`/post/${postId}`} aria-label={`Open shared post${author ? ` by ${author.name}` : ''}`}>
      <span className="shared-author">{author && <Avatar user={author} size={22} />}<strong>{author?.name ?? 'Shared post'}</strong></span>
      {post && post.kind !== 'text' && (
        <span className="shared-media">
          {picture ? <img src={picture} alt="" loading="lazy" /> : post.kind === 'video' && <video src={post.media} preload="metadata" muted playsInline />}
          {post.kind === 'video' && <PlayIcon size={40} className="shared-play" />}
        </span>
      )}
      {(words || !post) && <span className="shared-words">{words || 'Open post'}</span>}
    </Link>
  )
}

interface Props {
  m: Message
  sender?: User // shown in Crews, on the first of a run of messages
  inCrew: boolean
  first: boolean
  highlight: boolean
  onMenu: () => void
  onReact: (emoji: string) => void
  onVote: (choice: number) => void
  onJump: (id: string) => void
}

export default function Bubble({ m, sender, inCrew, first, highlight, onMenu, onReact, onVote, onJump }: Props) {
  const hold = useRef<number>(undefined)
  const [held, setHeld] = useState(false)
  const draft = m.id.startsWith('draft-')
  const release = () => { window.clearTimeout(hold.current); setHeld(false) }
  useEffect(() => release, [])
  const open = () => { release(); if (!draft && !m.deleted) onMenu() }

  let body: ReactNode
  if (m.deleted) body = <p className="gone"><Ban size={14} aria-hidden="true" /> This message was deleted</p>
  else if (m.mediaKind === 'photo') body = <><a href={m.mediaUrl} target="_blank" rel="noreferrer"><img className="chat-photo" src={m.mediaUrl} alt="Photo message" /></a>{m.text && <Words text={m.text} />}</>
  else if (m.mediaKind === 'video') body = <video className="chat-video" src={m.mediaUrl} controls playsInline preload="metadata" aria-label="Video message" />
  else if (m.mediaKind === 'voice') body = <VoicePlayer src={m.mediaUrl ?? ''} />
  else if (m.mediaKind === 'file') body = (
    <a className="chat-file" href={m.mediaUrl} target="_blank" rel="noreferrer" download>
      <span><FileText size={22} aria-hidden="true" /></span>
      <span><strong>{m.fileName ?? 'File'}</strong><small>{m.fileName?.split('.').pop()?.toUpperCase()} · tap to open</small></span>
    </a>
  )
  else if (m.mediaKind === 'poll') body = (
    <div className="poll">
      <strong>{m.text}</strong>
      <small>{m.poll?.many ? 'Choose one or more' : 'Choose one'}</small>
      {m.poll?.choices.map((c, i) => (
        <button key={i} type="button" className="poll-choice" aria-pressed={c.mine} onClick={() => onVote(i)}>
          <i className="poll-check" aria-hidden="true">{c.mine && <Check size={12} />}</i>
          <span>{c.text}</span><b>{c.votes}</b>
          <i className="poll-bar" aria-hidden="true" style={{ width: `${m.poll!.voters ? (c.votes / m.poll!.voters) * 100 : 0}%` }} />
        </button>
      ))}
    </div>
  )
  else if (m.postId) body = <SharedPost postId={m.postId} />
  else body = <Words text={m.text} />

  const classes = [m.fromMe && 'mine', first && 'first', highlight && 'flash', inCrew && !m.fromMe && 'crewed'].filter(Boolean).join(' ')
  return (
    <li id={`m-${m.id}`} className={classes}>
      {inCrew && !m.fromMe && first && sender && <Link className="bubble-face" to={`/signature/${sender.id}`} aria-label={sender.name}><Avatar user={sender} size={28} story="off" /></Link>}
      <div
        className={['bubble', m.postId && 'post-bubble', (m.mediaKind === 'photo' || m.mediaKind === 'video') && 'media-bubble', held && 'held'].filter(Boolean).join(' ')}
        onContextMenu={(e) => { e.preventDefault(); open() }}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse') { setHeld(true); hold.current = window.setTimeout(open, 450) } }}
        onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      >
        {inCrew && !m.fromMe && first && <span className={`sender ${tone(m.senderId ?? '')}`}>{m.senderName}</span>}
        {m.forwarded && <span className="forwarded"><Forward size={12} aria-hidden="true" /> Forwarded</span>}
        {m.reply && <button type="button" className="quote" onClick={() => onJump(m.reply!.id)}><b>{m.reply.name}</b><span>{m.reply.text}</span></button>}
        {body}
      </div>
      {m.reactions && (
        <div className="reactions">
          {m.reactions.map((r) => (
            <button key={r.emoji} type="button" aria-pressed={r.mine} aria-label={`${r.emoji} ${r.count}`} onClick={() => onReact(r.mine ? '' : r.emoji)}>
              {r.emoji}{r.count > 1 && <span>{r.count}</span>}
            </button>
          ))}
        </div>
      )}
      <small>
        {m.starred && <Star size={11} aria-label="Starred" fill="currentColor" />}
        {draft || m.deleted
          ? <span>{clock(m.createdAt)}</span>
          : <button type="button" className="time-button" aria-label={`Sent ${clock(m.createdAt)}. Message options`} onClick={onMenu}>{clock(m.createdAt)}</button>}
        {m.edited && <span>· Edited</span>}
        {m.fromMe && m.status && !m.deleted && <span className={m.status === 'Seen' ? 'seen' : undefined}>· {m.status}</span>}
      </small>
    </li>
  )
}
