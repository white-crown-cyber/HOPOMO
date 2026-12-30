// One open conversation, one-to-one or a Crew.
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Phone, BellOff, Copy, Flag, Info, Pencil, Pin, PinOff, Reply, Search, SmilePlus, Star, StarOff, Timer, Trash2, Users, X } from 'lucide-react'
import Attach from './Attach'
import Bubble from './Bubble'
import CrewInfoSheet from './CrewInfoSheet'
import { DeleteSheet, ForwardSheet, PollModal, ReactionBar, SearchSheet, SeenBySheet, StarredSheet, TimerSheet, TIMER_LABELS } from './sheets'
import { dayLabel } from './day'
import ReportModal from '../safety/ReportModal'
import EmojiPicker from '../../shared/components/EmojiPicker'
import Avatar from '../../shared/components/Avatar'
import Menu from '../../shared/components/Menu'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import { toast } from '../../shared/components/toast'
import { SendIcon } from '../../shared/icons/icons'
import { useUsers } from '../../shared/store/appStore'
import { useRelay } from '../../shared/store/relayStore'
import { deleteMessage, editMessage, muteCrew, pinMessage, postTyping, reactTo, setChatTimer, starMessage, votePoll } from '../../shared/services/relayApi'
import type { Conversation, Message, User } from '../../shared/types/models'
import useCallControls from '../calls/useCallControls'

type Sheet = 'search' | 'starred' | 'timer' | 'poll' | 'info' | 'report' | null

export default function Chat({ chat }: { chat: Conversation }) {
  const users = useUsers()
  const crew = chat.crew
  const unknown: User = { id: chat.userId, name: 'Unknown', handle: 'unknown', bio: '', followers: 0, following: 0, followsMe: false, joinedAt: 0 }
  const user: User = crew ? { ...unknown, name: crew.name, avatar: crew.photo } : users.find((u) => u.id === chat.userId) ?? unknown
  const { send, act, answerRequest, markSeen, loadOlder } = useRelay()
  const [loadingOlder, setLoadingOlder] = useState(false)
  const calls = useCallControls(crew ? '' : chat.userId, user.name)
  const last = chat.messages[chat.messages.length - 1]
  const [text, setText] = useState('')
  const [replying, setReplying] = useState<Message>()
  const [editing, setEditing] = useState<Message>()
  const [reacting, setReacting] = useState<{ id: string; at: DOMRect }>()
  const [deleting, setDeleting] = useState<Message>()
  const [forwarding, setForwarding] = useState<string>()
  const [reporting, setReporting] = useState<string>()
  const [seenBy, setSeenBy] = useState<Message>()
  const [sheet, setSheet] = useState<Sheet>(null)
  const [flash, setFlash] = useState<string>()
  const field = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const lastTyped = useRef(0)
  const reactingTo = chat.messages.find((m) => m.id === reacting?.id)
  const canSend = !crew || crew.canSend

  // Tell the others now and then while writing, not on every key.
  function type(value: string) {
    setText(value)
    if (value && !chat.request && Date.now() - lastTyped.current > 2500) {
      lastTyped.current = Date.now()
      void postTyping(chat.userId).catch(() => {})
    }
  }

  // Opening a chat marks it Seen. A request is not marked until it is accepted.
  useEffect(() => {
    if (chat.unread && !chat.request) void markSeen(chat.userId)
  }, [chat.userId, chat.unread, chat.request, chat.messages.length, markSeen])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [last?.id, chat.typing]) // not when older messages are added above

  function jump(id: string) {
    const target = document.getElementById(`m-${id}`)
    if (!target) return toast('That message is further back. Load older messages to find it.')
    target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    setFlash(id)
    window.setTimeout(() => setFlash(undefined), 1400)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const message = text.trim()
    if (!message) return
    setText('')
    if (editing) {
      setEditing(undefined)
      await act(chat.userId, editing.id, (m) => ({ ...m, text: message, edited: true }), () => editMessage(editing.id, message))
      return
    }
    const replyTo = replying?.id
    setReplying(undefined)
    // A message that could not be sent goes back into the box.
    if (!(await send(chat.userId, message, undefined, undefined, replyTo ? { replyTo } : undefined))) setText((typed) => typed || message)
  }

  const react = (m: Message, emoji: string) => void act(chat.userId, m.id, (old) => {
    // Show my change at once; the server's counts follow.
    const list = (old.reactions ?? []).map((r) => (r.mine ? { ...r, mine: false, count: r.count - 1 } : r)).filter((r) => r.count > 0)
    if (emoji) {
      const same = list.find((r) => r.emoji === emoji)
      if (same) { same.count += 1; same.mine = true } else list.push({ emoji, count: 1, mine: true })
    }
    return { ...old, reactions: list.length ? list : undefined }
  }, () => reactTo(m.id, emoji || null))

  function replyTo(m: Message) {
    setEditing(undefined)
    setReplying(m)
    field.current?.focus() // at once, so a phone opens its keyboard
  }

  // Everything behind a message's three dots.
  function itemsFor(m: Message) {
    const focus = () => window.setTimeout(() => field.current?.focus(), 250)
    const pinned = chat.pins?.some((p) => p.id === m.id)
    const del = { label: 'Delete', icon: Trash2, danger: true, onSelect: () => setDeleting(m) }
    if (m.deleted) return [del]
    const canEdit = m.fromMe && !m.mediaKind && !m.postId && !m.forwarded && Date.now() - m.createdAt < 15 * 60_000
    const talking = !chat.request && canSend
    return [
      ...(talking ? [{ label: 'Reply', icon: Reply, onSelect: () => { setEditing(undefined); setReplying(m); focus() } }] : []),
      ...(!chat.request ? [{ label: 'React', icon: SmilePlus, onSelect: () => { const at = document.getElementById(`m-${m.id}`)?.querySelector('.bubble')?.getBoundingClientRect(); if (at) setReacting({ id: m.id, at }) } }] : []),
      ...(m.text ? [{ label: 'Copy text', icon: Copy, onSelect: () => void navigator.clipboard.writeText(m.text).then(() => toast('Copied.'), () => toast('Could not copy.')) }] : []),
      ...(canEdit ? [{ label: 'Edit', icon: Pencil, onSelect: () => { setReplying(undefined); setEditing(m); setText(m.text); focus() } }] : []),
      { label: m.starred ? 'Remove star' : 'Star', icon: m.starred ? StarOff : Star, onSelect: () => void act(chat.userId, m.id, (old) => ({ ...old, starred: !m.starred }), () => starMessage(m.id, !m.starred)) },
      ...(!chat.request ? [{ label: pinned ? 'Unpin' : 'Pin', icon: pinned ? PinOff : Pin, onSelect: () => void act(chat.userId, m.id, null, () => pinMessage(m.id, !pinned)) }] : []),
      ...(m.fromMe && crew ? [{ label: 'Seen by', icon: Info, onSelect: () => setSeenBy(m) }] : []),
      ...(!m.fromMe ? [{ label: 'Report', icon: Flag, danger: true, onSelect: () => setReporting(m.id) }] : []),
      del,
    ]
  }

  const typers = chat.typingIds?.map((id) => users.find((u) => u.id === id)?.name.split(' ')[0] ?? 'Someone') ?? []
  const subtitle = chat.typing ? (crew ? `${typers.join(', ')} typing…` : 'typing…')
    : crew ? `${crew.members} ${crew.members === 1 ? 'member' : 'members'}` : `@${user.handle}`

  const menuItems = [
    { label: 'Search', icon: Search, onSelect: () => setSheet('search') },
    { label: 'Starred messages', icon: Star, onSelect: () => setSheet('starred') },
    { label: 'Disappearing messages', icon: Timer, onSelect: () => setSheet('timer') },
    ...(crew ? [
      { label: 'Crew info', icon: Users, onSelect: () => setSheet('info') },
      { label: crew.muted ? 'Unmute' : 'Mute', icon: BellOff, onSelect: () => void act(chat.userId, '', null, () => muteCrew(chat.userId, !crew.muted)) },
      ...(crew.role === 'owner' ? [] : [{ label: 'Report Crew', icon: Flag, danger: true, onSelect: () => setSheet('report') }]),
    ] : []),
  ]

  const pin = chat.pins?.[0]
  return (
    <>
      <section className="chat" aria-label={`Chat with ${user.name}`}>
        <div className="chat-top">
          <header className="row">
            <Link className="icon-button back" to="/relay" aria-label="Back to conversations"><ArrowLeft size={20} /></Link>
            <Avatar user={user} size={40} story={crew ? 'off' : 'open'} />
            {crew ? (
              <button type="button" className="grow who" onClick={() => setSheet('info')}><strong>{user.name}</strong><span className={chat.typing ? 'typing-text' : undefined}>{subtitle}</span></button>
            ) : (
              <Link className="grow who" to={`/signature/${user.id}`}><strong>{user.name}{user.verified && <VerifiedBadge size={16} />}</strong><span className={chat.typing ? 'typing-text' : undefined}>{subtitle}</span></Link>
            )}
            {!crew && !chat.request && <button type="button" className="icon-button" aria-label="Voice call" onClick={calls.press}><Phone size={20} /></button>}
            <button type="button" className="icon-button" aria-label="Search messages" onClick={() => setSheet('search')}><Search size={20} /></button>
            {!chat.request && <Menu label="Chat options" items={[...menuItems, ...calls.menuItems]} />}
          </header>
          {calls.banner}
          {pin && (
            <button type="button" className="pinned" onClick={() => jump(pin.id)}>
              <Pin size={14} aria-hidden="true" />
              <span><b>Pinned{chat.pins!.length > 1 ? ` · ${chat.pins!.length}` : ''}</b>{pin.text}</span>
            </button>
          )}
          {!!chat.timer && <p className="timer-note"><Timer size={12} aria-hidden="true" /> Messages disappear after {TIMER_LABELS.find(([s]) => s === chat.timer)?.[1]}</p>}
        </div>

        <ol aria-live="polite" aria-label="Messages">
          {chat.messages.length === 0 && <li className="muted empty-chat">Say hello to {user.name}.</li>}
          {chat.hasOlder && (
            <li className="older"><button type="button" className="link" disabled={loadingOlder}
              onClick={() => { setLoadingOlder(true); void loadOlder(chat.userId).finally(() => setLoadingOlder(false)) }}>{loadingOlder ? 'Loading…' : 'Show older messages'}</button></li>
          )}
          {chat.messages.map((m, i) => {
            const before = chat.messages[i - 1]
            const day = dayLabel(m.createdAt)
            const newDay = !before || dayLabel(before.createdAt) !== day
            if (m.mediaKind === 'event') {
              return (
                <Fragment key={m.id}>
                  {newDay && <li className="chat-day">{day}</li>}
                  <li className="chat-event">{m.fromMe ? 'You' : m.senderName} {m.text}</li>
                </Fragment>
              )
            }
            const first = newDay || before.mediaKind === 'event' || before.fromMe !== m.fromMe || before.senderId !== m.senderId
            return (
              <Fragment key={m.id}>
                {newDay && <li className="chat-day">{day}</li>}
                <Bubble m={m} inCrew={!!crew} first={first} highlight={flash === m.id} sender={users.find((u) => u.id === m.senderId)}
                  items={m.id.startsWith('draft-') ? [] : itemsFor(m)} onJump={jump}
                  onHold={(at) => { if (!chat.request) setReacting({ id: m.id, at }) }}
                  onReply={chat.request || !canSend || m.deleted || m.id.startsWith('draft-') ? undefined : () => replyTo(m)}
                  onForward={m.deleted || m.mediaKind === 'poll' || m.id.startsWith('draft-') ? undefined : () => setForwarding(m.id)} onReact={(e) => react(m, e)}
                  onVote={(choice) => void act(chat.userId, m.id, null, () => votePoll(m.id, choice))} />
              </Fragment>
            )
          })}
          {chat.typing && !chat.request && (
            <li className="typing" aria-label={subtitle}><div className="bubble"><i /><i /><i /></div></li>
          )}
          <div ref={end} />
        </ol>

        {chat.request ? (
          <div className="request">
            <p className="muted">{user.name} wants to message you.</p>
            <button className="button primary" onClick={() => void answerRequest(chat.userId, true)}>Accept</button>
            <button className="button" onClick={() => { void answerRequest(chat.userId, false); navigate('/relay') }}>Decline</button>
          </div>
        ) : !canSend ? (
          <div className="request"><p>Only admins can send messages in this Crew.</p></div>
        ) : (
          <div className="chat-foot">
            {(replying || editing) && (
              <div className="context-bar">
                <span><b>{editing ? 'Editing message' : `Replying to ${replying!.fromMe ? 'yourself' : replying!.senderName ?? user.name}`}</b>{(editing ?? replying)!.preview ?? (editing ?? replying)!.text}</span>
                <button type="button" className="icon-button" aria-label="Cancel" onClick={() => { if (editing) setText(''); setEditing(undefined); setReplying(undefined) }}><X size={18} /></button>
              </div>
            )}
            <EmojiPicker target={field} />
            <div className="composer">
              {!editing && <Attach part="plus" mic={false} onPoll={() => setSheet('poll')} onSend={(media) => send(chat.userId, '', undefined, media)} />}
              <form className="row" onSubmit={submit}>
                <input ref={field} className="input grow" value={text} onChange={(e) => type(e.target.value)} placeholder="Message" aria-label="Message" maxLength={1000} />
                {(text.trim() || editing) && <button className="send-round" aria-label={editing ? 'Save changes' : 'Send message'} disabled={!text.trim()}><SendIcon size={20} /></button>}
              </form>
              <Attach part="mic" mic={!text.trim() && !editing} onPoll={() => {}} onSend={(media) => send(chat.userId, '', undefined, media)} />
            </div>
          </div>
        )}
      </section>

      {reacting && reactingTo && <ReactionBar at={reacting.at} mine={reactingTo.reactions?.find((r) => r.mine)?.emoji} onPick={(e) => react(reactingTo, e)} onClose={() => setReacting(undefined)} />}
      {deleting && <DeleteSheet everyone={!deleting.deleted && (deleting.fromMe || (!!crew && crew.role !== 'member'))} onClose={() => setDeleting(undefined)}
        onDelete={(all) => void act(chat.userId, deleting.id, (m) => (all ? { ...m, deleted: true, text: '', reactions: undefined } : null), () => deleteMessage(deleting.id, all))} />}
      {forwarding && <ForwardSheet messageId={forwarding} onClose={() => setForwarding(undefined)} />}
      {reporting && <ReportModal type="message" targetId={reporting} onClose={() => setReporting(undefined)} />}
      {seenBy && <SeenBySheet m={seenBy} chatId={chat.userId} onClose={() => setSeenBy(undefined)} />}
      {sheet === 'search' && <SearchSheet chatId={chat.userId} onClose={() => setSheet(null)} onPick={(m) => { setSheet(null); window.setTimeout(() => jump(m.id), 250) }} />}
      {sheet === 'starred' && <StarredSheet chatId={chat.userId} onClose={() => setSheet(null)} onPick={(m) => { setSheet(null); window.setTimeout(() => jump(m.id), 250) }} />}
      {sheet === 'timer' && <TimerSheet value={chat.timer ?? 0} onClose={() => setSheet(null)} onPick={(s) => void act(chat.userId, '', null, () => setChatTimer(chat.userId, s))} />}
      {sheet === 'poll' && <PollModal onClose={() => setSheet(null)} onSend={(question, choices, many) => void send(chat.userId, question, undefined, undefined, { poll: { choices, many } })} />}
      {sheet === 'info' && crew && <CrewInfoSheet chat={chat} onClose={() => setSheet(null)} />}
      {sheet === 'report' && <ReportModal type="crew" targetId={chat.userId} onClose={() => setSheet(null)} />}
    </>
  )
}
