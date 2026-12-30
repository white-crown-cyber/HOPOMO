// The sheets and dialogs of one conversation: message actions, forward, poll, search, starred, disappearing messages.
import { useEffect, useState, type FormEvent } from 'react'
import { Copy, Flag, Forward, Info, Pencil, Pin, PinOff, Plus, Reply, Star, StarOff, Trash2, X } from 'lucide-react'
import BottomSheet from '../../shared/components/BottomSheet'
import Modal from '../../shared/components/Modal'
import Avatar from '../../shared/components/Avatar'
import { toast } from '../../shared/components/toast'
import { EMOJI } from '../../shared/components/emojiSet'
import { useConversations, useUsers } from '../../shared/store/appStore'
import { fetchCrew, fetchStarred, forwardMessage, searchChat, type CrewInfo } from '../../shared/services/relayApi'
import type { Conversation, Message } from '../../shared/types/models'
import { timeAgo } from '../../shared/utils/format'

const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🙏']
const EDIT_MS = 15 * 60_000

export interface MessageActions {
  react: (emoji: string) => void
  reply: () => void
  forward: () => void
  edit: () => void
  star: () => void
  pin: () => void
  remove: (everyone: boolean) => void
  report: () => void
  seenBy: () => void
}

export function MessageSheet({ m, chat, actions, onClose }: { m: Message; chat: Conversation; actions: MessageActions; onClose: () => void }) {
  const [more, setMore] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const admin = !!chat.crew && chat.crew.role !== 'member'
  const pinned = chat.pins?.some((p) => p.id === m.id)
  const canEdit = m.fromMe && !m.mediaKind && !m.postId && !m.forwarded && Date.now() - m.createdAt < EDIT_MS
  const mine = m.reactions?.find((r) => r.mine)?.emoji
  const run = (action: () => void) => () => { onClose(); action() }
  const item = (label: string, Icon: typeof Copy, action: () => void, danger = false) =>
    <button type="button" className={danger ? 'sheet-item menu-item danger' : 'sheet-item menu-item'} onClick={action}><Icon size={18} aria-hidden="true" />{label}</button>

  return (
    <BottomSheet title="Message" fit onClose={onClose}>
      {!chat.request && (
        <div className="quick-react" role="group" aria-label="React">
          {QUICK.map((e) => <button key={e} type="button" aria-pressed={mine === e} onClick={run(() => actions.react(mine === e ? '' : e))}>{e}</button>)}
          <button type="button" aria-label="More emoji" aria-expanded={more} onClick={() => setMore(!more)}><Plus size={20} /></button>
        </div>
      )}
      {more && <div className="all-react">{EMOJI.map(([name, code]) => <button key={name} type="button" aria-label={name} onClick={run(() => actions.react(String.fromCodePoint(code)))}>{String.fromCodePoint(code)}</button>)}</div>}
      {!deleting ? (
        <>
          {!chat.request && item('Reply', Reply, run(actions.reply))}
          {m.text && item('Copy text', Copy, run(() => void navigator.clipboard.writeText(m.text).then(() => toast('Copied.'), () => toast('Could not copy.'))))}
          {m.mediaKind !== 'poll' && item('Forward', Forward, run(actions.forward))}
          {canEdit && item('Edit', Pencil, run(actions.edit))}
          {item(m.starred ? 'Remove star' : 'Star', m.starred ? StarOff : Star, run(actions.star))}
          {!chat.request && item(pinned ? 'Unpin' : 'Pin', pinned ? PinOff : Pin, run(actions.pin))}
          {m.fromMe && chat.crew && item('Seen by', Info, run(actions.seenBy))}
          {!m.fromMe && item('Report', Flag, run(actions.report), true)}
          {item('Delete', Trash2, () => setDeleting(true), true)}
        </>
      ) : (
        <>
          {item('Delete for me', Trash2, run(() => actions.remove(false)), true)}
          {(m.fromMe || admin) && item('Delete for everyone', Trash2, run(() => actions.remove(true)), true)}
          {item('Cancel', X, () => setDeleting(false))}
        </>
      )}
    </BottomSheet>
  )
}

export function ForwardSheet({ messageId, onClose }: { messageId: string; onClose: () => void }) {
  const chats = useConversations().filter((c) => !c.request && (!c.crew || c.crew.canSend))
  const users = useUsers()
  const [picked, setPicked] = useState<string[]>([])
  const [sending, setSending] = useState(false)

  async function send() {
    setSending(true)
    try {
      await forwardMessage(messageId, picked)
      toast('Forwarded.')
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'It could not be forwarded.')
      setSending(false)
    }
  }

  return (
    <BottomSheet title="Forward to" size="full" onClose={onClose}
      footer={<button type="button" className="button primary grow" disabled={!picked.length || sending} onClick={() => void send()}>Forward{picked.length ? ` (${picked.length})` : ''}</button>}>
      <ul className="list pick-list">
        {chats.map((c) => {
          const person = c.crew ? { ...users[0], id: c.userId, name: c.crew.name, avatar: c.crew.photo } : users.find((u) => u.id === c.userId)
          if (!person) return null
          const on = picked.includes(c.userId)
          return (
            <li key={c.id}>
              <label className="pick-row">
                <Avatar user={person} size={40} story="off" />
                <span className="grow">{person.name}</span>
                <input type="checkbox" checked={on} disabled={!on && picked.length >= 5} onChange={() => setPicked(on ? picked.filter((x) => x !== c.userId) : [...picked, c.userId])} />
              </label>
            </li>
          )
        })}
      </ul>
    </BottomSheet>
  )
}

export function PollModal({ onSend, onClose }: { onSend: (question: string, choices: string[], many: boolean) => void; onClose: () => void }) {
  const [question, setQuestion] = useState('')
  const [choices, setChoices] = useState(['', ''])
  const [many, setMany] = useState(false)
  const filled = choices.map((c) => c.trim()).filter(Boolean)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!question.trim() || filled.length < 2) return
    onSend(question.trim(), filled, many)
    onClose()
  }

  return (
    <Modal title="New poll" onClose={onClose}>
      <form className="crew-form" onSubmit={submit}>
        <label>Question<input className="input" value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} /></label>
        {choices.map((c, i) => (
          <input key={i} className="input" aria-label={`Choice ${i + 1}`} placeholder={`Choice ${i + 1}`} value={c} maxLength={100}
            onChange={(e) => {
              const next = choices.map((x, n) => (n === i ? e.target.value : x))
              setChoices(i === next.length - 1 && e.target.value && next.length < 10 ? [...next, ''] : next)
            }} />
        ))}
        <label className="check"><input type="checkbox" checked={many} onChange={(e) => setMany(e.target.checked)} />Allow more than one answer</label>
        <button className="button primary" disabled={!question.trim() || filled.length < 2}>Send poll</button>
      </form>
    </Modal>
  )
}

function Results({ list, empty, onPick }: { list: Message[] | null; empty: string; onPick: (m: Message) => void }) {
  if (!list) return <p className="muted pad">Loading…</p>
  if (!list.length) return <p className="muted pad">{empty}</p>
  return (
    <ul className="list results">
      {list.map((m) => (
        <li key={m.id}>
          <button type="button" onClick={() => onPick(m)}>
            <span><strong>{m.fromMe ? 'You' : m.senderName}</strong><small>{timeAgo(m.createdAt)}</small></span>
            <span>{m.preview ?? m.text}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function SearchSheet({ chatId, onPick, onClose }: { chatId: string; onPick: (m: Message) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Message[] | null>([])
  useEffect(() => {
    if (!q.trim()) { setFound([]); return }
    let current = true
    setFound(null)
    const wait = window.setTimeout(() => void searchChat(chatId, q).then((r) => { if (current) setFound(r) }, () => { if (current) setFound([]) }), 300)
    return () => { current = false; window.clearTimeout(wait) }
  }, [q, chatId])
  return (
    <BottomSheet title="Search messages" size="full" onClose={onClose}>
      <input className="input search-field" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this chat" aria-label="Search this chat" maxLength={60} />
      <Results list={found} empty={q.trim() ? 'Nothing found.' : 'Type a word to search.'} onPick={onPick} />
    </BottomSheet>
  )
}

export function StarredSheet({ chatId, onPick, onClose }: { chatId: string; onPick: (m: Message) => void; onClose: () => void }) {
  const [list, setList] = useState<Message[] | null>(null)
  useEffect(() => { void fetchStarred(chatId).then(setList, () => setList([])) }, [chatId])
  return (
    <BottomSheet title="Starred messages" size="full" onClose={onClose}>
      <Results list={list} empty="Hold a message and choose Star to keep it here." onPick={onPick} />
    </BottomSheet>
  )
}

export const TIMER_LABELS: [number, string][] = [[0, 'Off'], [86400, '24 hours'], [604800, '7 days'], [7776000, '90 days']]

export function TimerSheet({ value, onPick, onClose }: { value: number; onPick: (seconds: number) => void; onClose: () => void }) {
  return (
    <BottomSheet title="Disappearing messages" fit onClose={onClose}>
      <p className="muted pad">New messages are removed for everyone after this time. Older messages stay.</p>
      {TIMER_LABELS.map(([seconds, label]) => (
        <button key={seconds} type="button" className="sheet-item menu-item" aria-pressed={value === seconds} onClick={() => { onClose(); onPick(seconds) }}>
          <span className="grow">{label}</span>{value === seconds && '✓'}
        </button>
      ))}
    </BottomSheet>
  )
}

export function SeenBySheet({ m, chatId, onClose }: { m: Message; chatId: string; onClose: () => void }) {
  const [info, setInfo] = useState<CrewInfo | null>(null)
  useEffect(() => { void fetchCrew(chatId).then(setInfo, () => toast('Could not load.')) }, [chatId])
  const others = info?.members.filter((p) => p.id !== m.senderId) ?? []
  const group = (title: string, list: CrewInfo['members']) => list.length > 0 && (
    <>
      <h3 className="section-label">{title}</h3>
      <ul className="list">{list.map((p) => (
        <li key={p.id} className="pick-row"><Avatar user={{ id: p.id, name: p.displayName, avatar: p.avatarUrl ?? undefined, handle: p.username, bio: '', followers: 0, following: 0, followsMe: false, joinedAt: 0 }} size={36} story="off" /><span className="grow">{p.displayName}</span></li>
      ))}</ul>
    </>
  )
  return (
    <BottomSheet title="Seen by" onClose={onClose}>
      {!info ? <p className="muted pad">Loading…</p> : (
        <>
          {group('Seen', others.filter((p) => p.readAt >= m.createdAt))}
          {group('Not seen yet', others.filter((p) => p.readAt < m.createdAt))}
          {!others.length && <p className="muted pad">You are the only one here.</p>}
        </>
      )}
    </BottomSheet>
  )
}
