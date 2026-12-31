// The call button of a one-to-one chat: Bonded people can call at once, others must both agree.
import { useEffect, useState } from 'react'
import { PhoneOff } from 'lucide-react'
import { toast } from '../../shared/components/toast'
import { call, fetchPermission, setPermission, useCall, type Permission } from '../../shared/services/call'
import './calls.css'

export default function useCallControls(userId: string, name: string) {
  const [state, setState] = useState<{ userId: string; permission: Permission }>({ userId: '', permission: 'none' })
  const [asking, setAsking] = useState(false)
  const version = useCall((s) => s.permissions)
  const permission = state.userId === userId ? state.permission : 'none'

  useEffect(() => {
    if (!userId) return
    let gone = false
    fetchPermission(userId).then((p) => { if (!gone) setState({ userId, permission: p }) }).catch(() => {})
    return () => { gone = true }
  }, [userId, version])

  const change = (action: 'request' | 'allow' | 'off') =>
    void setPermission(userId, action)
      .then((p) => { setState({ userId, permission: p }); setAsking(false) })
      .catch((error: Error) => toast(error.message))

  function press() {
    if (permission === 'allowed') void call(userId, name)
    else if (permission === 'sent') toast(`Waiting for ${name} to allow voice calls.`)
    else setAsking(true) // "none", or I turned calls off
  }

  const banner = permission === 'received' ? (
    <div className="call-ask">
      <p><b>{name}</b> wants to allow voice calls.</p>
      <button type="button" className="button primary" onClick={() => change('allow')}>Allow</button>
      <button type="button" className="button" onClick={() => change('off')}>No</button>
    </div>
  ) : asking && permission === 'off' ? (
    <div className="call-ask">
      <p>You turned voice calls off.</p>
      <button type="button" className="button primary" onClick={() => change('request')}>Turn on</button>
      <button type="button" className="button" onClick={() => setAsking(false)}>Cancel</button>
    </div>
  ) : asking && permission === 'none' ? (
    <div className="call-ask">
      <p>Voice calls work only when you both allow them.</p>
      <button type="button" className="button primary" onClick={() => change('request')}>Ask {name.split(' ')[0]}</button>
      <button type="button" className="button" onClick={() => setAsking(false)}>Cancel</button>
    </div>
  ) : null

  const menuItems = permission === 'allowed' || permission === 'sent'
    ? [{ label: permission === 'sent' ? 'Cancel call request' : 'Turn off voice calls', icon: PhoneOff, onSelect: () => change('off') }]
    : []

  return { press, banner, menuItems }
}
