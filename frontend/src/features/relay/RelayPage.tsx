// One-to-one messaging with message requests. Wide screens show list and chat side by side.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import AppHeader from '../../app/layouts/AppHeader'
import EmojiPicker from '../../shared/components/EmojiPicker'
import Avatar from '../../shared/components/Avatar'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import Modal from '../../shared/components/Modal'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { ComposeIcon, SendIcon } from '../../shared/icons/icons'
import { useApp, useConversations, usePosts, useUsers } from '../../shared/store/appStore'
import { useRelay } from '../../shared/store/relayStore'
import { loadPost } from '../../shared/services/sync'
import type { Conversation, Message } from '../../shared/types/models'
import { plainText } from '../../shared/utils/plainText'
import { timeAgo } from '../../shared/utils/format'
import './relay.css'

const boxes = ['Messages', 'Requests'] as const

// Incoming messages after my last reply.
const unreadCount = (c: Conversation) => {
  if (!c.unread) return 0
  let n = 0
  for (let i = c.messages.length - 1; i >= 0 && !c.messages[i].fromMe; i--) n++
  return n || 1
}

export default function RelayPage() {
  const { chatId } = useParams()
  const chats = useConversations()
  const users = useUsers()
  const startChat = useApp((s) => s.startChat)
  const navigate = useNavigate()
  const [box, setBox] = useState<(typeof boxes)[number]>('Messages')
  const [composing, setComposing] = useState(false)
  const active = chats.find((c) => c.id === chatId)
  const list = chats.filter((c) => c.request === (box === 'Requests'))
  const unread = chats.filter((c) => !c.request).reduce((n, c) => n + unreadCount(c), 0)
  const requests = chats.filter((c) => c.request).length

  return (
    <div className={active ? 'relay chatting' : 'relay'}>
      <section className="chat-list" aria-label="Conversations">
        <h1 className="sr-only">Relay</h1>
        <AppHeader>
          <button className="icon-button" aria-label="New message" onClick={() => setComposing(true)}><ComposeIcon size={26} /></button>
        </AppHeader>
        <Tabs label="Inbox" options={boxes} value={box} onChange={setBox} variant="pills" badges={{ Messages: unread, Requests: requests }} className="has-header" />
        <ul className="list">
          {list.map((c) => {
            const user = users.find((u) => u.id === c.userId)
            if (!user) return null
            const last = c.messages[c.messages.length - 1]
            const n = unreadCount(c)
            return (
              <li key={c.id}>
                <Link className={n > 0 ? 'row chat-item unread' : 'row chat-item'} to={`/relay/${c.id}`} aria-current={c.id === chatId ? 'page' : undefined}>
                  <Avatar user={user} size={52} />
                  <span className="grow">
                    <strong>{user.name}{user.verified && <VerifiedBadge size={16} />}</strong>
                    <span className="preview">{last ? <>{last.fromMe ? 'You: ' : ''}{last.postId ? 'Shared a post' : last.text}</> : 'Say hello'}</span>
                  </span>
                  <span className="meta">
                    {last && <span className="muted">{timeAgo(last.createdAt)}</span>}
                    {n > 0 && <span className="count-pill" aria-label={`${n} unread`}>{n}</span>}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
        {list.length === 0 && <EmptyState title={box === 'Messages' ? 'No conversations' : 'No requests'} />}
      </section>
      {active ? <Chat key={active.id} chat={active} /> : (
        <div className="chat-empty"><EmptyState title={chatId ? 'Conversation not found' : 'Choose a conversation'} /></div>
      )}
      {composing && (
        <Modal title="New message" onClose={() => setComposing(false)}>
          <ul className="list send-list">
            {users.filter((u) => u.id !== users[0].id).map((u) => (
              <li key={u.id}>
                <button className="row person-pick" onClick={() => { setComposing(false); navigate(`/relay/${startChat(u.id)}`) }}>
                  <Avatar user={u} size={40} /><span className="grow"><strong>{u.name}</strong><span className="muted"> @{u.handle}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  )
}

function Bubble({ m }: { m: Message }) {
  const post = usePosts().find((p) => p.id === m.postId)
  const author = useUsers().find((u) => u.id === post?.authorId)
  const missing = !!m.postId && !post
  useEffect(() => { if (missing) void loadPost(m.postId!).catch(() => {}) }, [missing, m.postId])
  return (
    <li className={m.fromMe ? 'mine' : ''}>
      {m.postId ? (
        <Link className="shared-post" to={`/post/${m.postId}`}>
          <small>Shared post{author ? ` by ${author.name}` : ''}</small>
          <span>{plainText(post?.text ?? '') || 'Open post'}</span>
        </Link>
      ) : <p>{m.text}</p>}
      <small>{timeAgo(m.createdAt)}{m.status && ` · ${m.status}`}</small>
    </li>
  )
}

function Chat({ chat }: { chat: Conversation }) {
  const found = useUsers().find((u) => u.id === chat.userId)
  const user = found ?? { id: chat.userId, name: 'Unknown', handle: 'unknown', bio: '', followers: 0, following: 0, followsMe: false, joinedAt: 0 }
  const { send, answerRequest, markSeen } = useRelay()
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  // Opening a chat marks it Seen. A request is not marked until it is accepted.
  useEffect(() => {
    if (chat.unread && !chat.request) void markSeen(chat.userId)
  }, [chat.userId, chat.unread, chat.request, chat.messages.length, markSeen])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [chat.messages.length])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const message = text.trim()
    if (!message) return
    setText('')
    // A message that could not be sent goes back into the box.
    if (!(await send(chat.userId, message))) setText((typed) => typed || message)
  }

  return (
    <section className="chat" aria-label={`Chat with ${user.name}`}>
      <header className="row">
        <Link className="icon-button back" to="/relay" aria-label="Back to conversations"><ArrowLeft size={20} /></Link>
        <Avatar user={user} size={36} />
        <Link className="grow" to={`/signature/${user.id}`}><strong>{user.name}{user.verified && <VerifiedBadge size={16} />}</strong></Link>
      </header>
      <ol aria-live="polite" aria-label="Messages">
        {chat.messages.length === 0 && <li className="muted empty-chat">Say hello to {user.name}.</li>}
        {chat.messages.map((m) => <Bubble key={m.id} m={m} />)}
        <div ref={end} />
      </ol>
      {chat.request ? (
        <div className="request">
          <p className="muted">{user.name} wants to message you.</p>
          <button className="button primary" onClick={() => void answerRequest(chat.userId, true)}>Accept</button>
          <button className="button" onClick={() => { void answerRequest(chat.userId, false); navigate('/relay') }}>Decline</button>
        </div>
      ) : (
        <div>
          <form className="row" onSubmit={submit}>
            <input ref={field} className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message" aria-label="Message" maxLength={1000} />
            <EmojiPicker target={field} />
            <button className="button primary" aria-label="Send message" disabled={!text.trim()}><SendIcon size={20} /></button>
          </form>
        </div>
      )}
    </section>
  )
}
