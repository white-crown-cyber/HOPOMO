// Once when the app is opened: what is waiting.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing } from 'lucide-react'
import { useApp, useConversations, useNotifications } from '../../shared/store/appStore'
import './activity.css'

let shown = false

export default function OpenNotice() {
  const ready = useApp((s) => !!s.data)
  return ready ? <Notice /> : null
}

function Notice() {
  const activity = useNotifications().filter((n) => !n.read).length
  const chats = useConversations().filter((c) => c.request || (c.unread && !c.archived)).length
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (shown || !(activity || chats)) return
    shown = true
    setOpen(true)
  }, [activity, chats])
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => setOpen(false), 6000)
    return () => window.clearTimeout(timer)
  }, [open])

  if (!open) return null
  const words = [chats && `${chats} ${chats === 1 ? 'chat' : 'chats'}`, activity && `${activity} new in Activity`].filter(Boolean).join(' · ')
  return (
    <button type="button" className="open-notice" onClick={() => { setOpen(false); navigate(chats ? '/relay' : '/signature/activity') }}>
      <BellRing size={20} aria-hidden="true" />
      <span><b>Waiting for you</b>{words}</span>
    </button>
  )
}
