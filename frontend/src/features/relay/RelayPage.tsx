// Conversations and Crews with message requests. Wide screens show list and chat side by side.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArchiveRestore, AtSign, Bell, BellOff, Pin, PinOff, Search, Trash2, Users } from 'lucide-react'
import AppHeader from '../../app/layouts/AppHeader'
import Chat from './Chat'
import { NewCrewSheet } from './crewForms'
import Avatar from '../../shared/components/Avatar'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import Menu from '../../shared/components/Menu'
import { useRelay } from '../../shared/store/relayStore'
import { clearChat, muteCrew, setChatPrefs } from '../../shared/services/relayApi'
import Modal from '../../shared/components/Modal'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { ComposeIcon } from '../../shared/icons/icons'
import { useApp, useConversations, useMe, useUsers } from '../../shared/store/appStore'
import type { Conversation, User } from '../../shared/types/models'
import { timeAgo } from '../../shared/utils/format'
import './relay.css'
import './chat.css'

const boxes = ['All', 'Unread', 'Crews', 'Requests', 'Archived'] as const

const unreadOf = (c: Conversation) => (c.unread ? c.unreadCount || 1 : 0)

export default function RelayPage() {
  const { chatId } = useParams()
  const chats = useConversations()
  const users = useUsers()
  const me = useMe()
  const startChat = useApp((s) => s.startChat)
  const navigate = useNavigate()
  const [box, setBox] = useState<(typeof boxes)[number]>('All')
  const [composing, setComposing] = useState(false)
  const [newCrew, setNewCrew] = useState(false)
  const [query, setQuery] = useState('')
  const act = useRelay((s) => s.act)
  const [clearing, setClearing] = useState<Conversation>()
  const quiet = (c: Conversation) => !!(c.crew?.muted || c.muted)
  const prefs = (c: Conversation, body: Parameters<typeof setChatPrefs>[1]) => void act(c.userId, '', null, () => setChatPrefs(c.userId, body))
  const itemsFor = (c: Conversation) => [
    { label: c.pinned ? 'Unpin' : 'Pin to top', icon: c.pinned ? PinOff : Pin, onSelect: () => prefs(c, { pinned: !c.pinned }) },
    { label: quiet(c) ? 'Unmute' : 'Mute', icon: quiet(c) ? Bell : BellOff, onSelect: () => void act(c.userId, '', null, () => (c.crew ? muteCrew(c.userId, !c.crew.muted) : setChatPrefs(c.userId, { muted: !c.muted }))) },
    { label: c.archived ? 'Unarchive' : 'Archive', icon: c.archived ? ArchiveRestore : Archive, onSelect: () => prefs(c, { archived: !c.archived }) },
    { label: c.crew ? 'Clear messages' : 'Delete chat', icon: Trash2, danger: true, onSelect: () => setClearing(c) },
  ]
  const active = chats.find((c) => c.id === chatId)

  const person = (c: Conversation): User | undefined => (c.crew ? { ...me, id: c.userId, name: c.crew.name, avatar: c.crew.photo, verified: false } : users.find((u) => u.id === c.userId))
  const kept = chats.filter((c) => !c.request)
  const inbox = kept.filter((c) => !c.archived)
  const list = (box === 'Requests' ? chats.filter((c) => c.request) : box === 'Unread' ? inbox.filter((c) => c.unread) : box === 'Crews' ? inbox.filter((c) => c.crew) : box === 'Archived' ? kept.filter((c) => c.archived) : [...chats.filter((c) => c.request), ...inbox])
    .filter((c) => !query.trim() || person(c)?.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)) // pinned first, otherwise newest as before
  const unread = inbox.filter((c) => c.unread).length
  const requests = chats.length - kept.length
  // The newest requester's picture sits on the Requests button until you look.
  const seenRequest = useApp((s) => s.seenRequestAt)
  const latest = chats.filter((c) => c.request).map((c) => ({ userId: c.userId, at: c.messages[c.messages.length - 1]?.createdAt ?? 0 }))
    .sort((a, b) => b.at - a.at)[0]
  const requester = users.find((u) => u.id === latest?.userId)
  const newRequest = !!latest && latest.at > seenRequest
  useEffect(() => {
    if (box === 'Requests' && latest && latest.at > seenRequest) useApp.setState({ seenRequestAt: latest.at })
  }, [box, latest, seenRequest])

  function preview(c: Conversation) {
    const last = c.messages[c.messages.length - 1]
    if (c.typing) return <em className="typing-text">typing…</em>
    if (!last) return 'Say hello'
    const words = last.deleted ? 'Deleted message' : last.preview ?? (last.mediaKind === 'photo' ? 'Photo' : last.mediaKind === 'voice' ? 'Voice message' : last.postId ? 'Shared a post' : last.text)
    if (last.mediaKind === 'event') return `${last.fromMe ? 'You' : last.senderName} ${words}`
    return <>{last.fromMe ? 'You: ' : c.crew ? `${last.senderName?.split(' ')[0]}: ` : ''}{words}</>
  }

  return (
    <div className={active ? 'relay chatting' : 'relay'}>
      <section className="chat-list" aria-label="Conversations">
        <h1 className="sr-only">Relay</h1>
        <AppHeader>
          <button className="icon-button" aria-label="New Crew" onClick={() => setNewCrew(true)}><Users size={24} /></button>
          <button className="icon-button" aria-label="New message" onClick={() => setComposing(true)}><ComposeIcon size={26} /></button>
        </AppHeader>
        <label className="list-search">
          <Search size={16} aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats and Crews" aria-label="Search chats and Crews" />
        </label>
        <Tabs label="Inbox" options={boxes} value={box} onChange={setBox} variant="pills" badges={{ Unread: unread, Requests: requests }}
          faces={newRequest && requester ? { Requests: <span className="face"><Avatar user={requester} size={20} /></span> } : undefined} />
        <ul className="list">
          {list.map((c) => {
            const user = person(c)
            if (!user) return null
            const last = c.messages[c.messages.length - 1]
            const n = unreadOf(c)
            return (
              <li key={c.id} className="chat-row">
                <Link className={['row chat-item', n > 0 && 'unread', quiet(c) && 'muted-chat'].filter(Boolean).join(' ')} to={`/relay/${c.id}`} aria-current={c.id === chatId ? 'page' : undefined}>
                  <span className="chat-face">
                    <Avatar user={user} size={52} story={c.crew ? 'off' : 'open'} />
                    {c.crew && <i aria-hidden="true"><Users size={11} /></i>}
                  </span>
                  <span className="grow">
                    <strong>{user.name}{user.verified && <VerifiedBadge size={16} />}{quiet(c) && <BellOff size={13} aria-label="Muted" />}{c.pinned && <Pin size={13} aria-label="Pinned" />}</strong>
                    <span className="preview">{preview(c)}</span>
                  </span>
                  <span className="meta">
                    {last && <span className="muted">{timeAgo(last.createdAt)}</span>}
                    <span className="marks">
                      {c.mentioned && <span className="count-pill" aria-label="You were mentioned"><AtSign size={12} /></span>}
                      {n > 0 && <span className="count-pill" aria-label={`${n} unread`}>{n > 99 ? '99+' : n}</span>}
                    </span>
                  </span>
                </Link>
                {!c.request && <Menu label={`Options for ${user.name}`} items={itemsFor(c)} />}
              </li>
            )
          })}
        </ul>
        {list.length === 0 && <EmptyState title={query.trim() ? 'Nothing found' : box === 'Requests' ? 'No requests' : box === 'Unread' ? 'Nothing unread' : box === 'Crews' ? 'No Crews yet' : 'No conversations'} />}
        {box === 'Crews' && !query.trim() && <button type="button" className="button primary new-crew-button" onClick={() => setNewCrew(true)}><Users size={18} /> New Crew</button>}
      </section>
      {active ? <Chat key={active.id} chat={active} /> : (
        <div className="chat-empty"><EmptyState title={chatId ? 'Conversation not found' : 'Choose a conversation'} /></div>
      )}
      {clearing && (
        <Modal title={clearing.crew ? 'Clear messages?' : 'Delete this chat?'} size="sm" onClose={() => setClearing(undefined)}>
          <p className="muted">The messages are removed for you only. This cannot be undone.</p>
          <div className="row">
            <button type="button" className="button grow" onClick={() => setClearing(undefined)}>Cancel</button>
            <button type="button" className="button primary grow" onClick={() => { const c = clearing; setClearing(undefined); void act(c.userId, '', null, () => clearChat(c.userId)); navigate('/relay') }}>Delete</button>
          </div>
        </Modal>
      )}
      {newCrew && <NewCrewSheet onClose={() => setNewCrew(false)} onDone={(id) => { setNewCrew(false); navigate(`/relay/${id}`) }} />}
      {composing && (
        <Modal title="New message" onClose={() => setComposing(false)}>
          <ul className="list send-list">
            {users.filter((u) => u.id !== users[0].id).map((u) => (
              <li key={u.id}>
                <button className="row person-pick" onClick={() => { setComposing(false); navigate(`/relay/${startChat(u.id)}`) }}>
                  <Avatar user={u} size={40} story="off" /><span className="grow"><strong>{u.name}</strong><span className="muted"> @{u.handle}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  )
}
