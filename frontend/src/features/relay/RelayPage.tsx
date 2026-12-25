// One-to-one messaging with message requests. Wide screens show list and chat side by side.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import AppHeader from '../../app/layouts/AppHeader'
import Avatar from '../../shared/components/Avatar'
import EmojiText from '../../shared/components/EmojiText'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import Modal from '../../shared/components/Modal'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { ComposeIcon, SendIcon } from '../../shared/icons/icons'
import { useApp, useConversations, usePosts, useUsers } from '../../shared/store/appStore'
import type { Conversation, Message } from '../../shared/types/models'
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
            const user = users.find((u) => u.id === c.userId)!
            const last = c.messages[c.messages.length - 1]
            const n = unreadCount(c)
            return (
              <li key={c.id}>
                <Link className={n > 0 ? 'row chat-item unread' : 'row chat-item'} to={`/relay/${c.id}`} aria-current={c.id === chatId ? 'page' : undefined}>
                  <Avatar user={user} size={52} />
                  <span className="grow">
                    <strong>{user.name}{user.verified && <VerifiedBadge size={16} />}</strong>
                    <span className="preview">
                      {last ? (
                        <>
                          {last.fromMe ? 'You: ' : ''}
                          {last.postId ? 'Shared a post' : <EmojiText text={last.text} />}
                        </>
                      ) : 'Say hello'}
                    </span>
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
  return (
    <li className={m.fromMe ? 'mine' : ''}>
      {m.postId ? (
        <Link className="shared-post" to={`/post/${m.postId}`}>
          <small>Shared post{author ? ` by ${author.name}` : ''}</small>
          <span><EmojiText text={post?.text || 'Open post'} /></span>
        </Link>
      ) : <p><EmojiText text={m.text} /></p>}
      <small>{timeAgo(m.createdAt)}{m.status && ` · ${m.status}`}</small>
    </li>
  )
}

function Chat({ chat }: { chat: Conversation }) {
  const user = useUsers().find((u) => u.id === chat.userId)!
  const { send, answerRequest, markChatRead } = useApp()
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => { markChatRead(chat.id) }, [chat.id, markChatRead])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [chat.messages.length])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    send(chat.id, text.trim())
    setText('')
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
          <button className="button primary" onClick={() => answerRequest(chat.id, true)}>Accept</button>
          <button className="button" onClick={() => { answerRequest(chat.id, false); navigate('/relay') }}>Decline</button>
        </div>
      ) : (
        <div>
          <p className="demo-note">Preview only: new messages are not delivered and stay “Relaying”.</p>
          <form className="row" onSubmit={submit}>
            <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message" aria-label="Message" maxLength={1000} />
            <button className="button primary" aria-label="Send message" disabled={!text.trim()}><SendIcon size={20} /></button>
          </form>
        </div>
      )}
    </section>
  )
}
