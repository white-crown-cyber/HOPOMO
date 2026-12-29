// Password and the devices signed in to this account.
import { useState, type FormEvent } from 'react'
import Modal from '../../shared/components/Modal'
import { Loading } from '../../shared/components/Loader'
import { toast } from '../../shared/components/toast'
import { changePassword, fetchDevices, signOutDevice, type Device } from '../../shared/services/accountApi'
import { fetchHasPassword } from '../../shared/services/safetyApi'
import { timeAgoLong } from '../../shared/utils/format'
import { useEffect } from 'react'

const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')

export default function SignInSecurity() {
  const [hasPassword, setHasPassword] = useState(false)
  const [dialog, setDialog] = useState<'password' | 'devices'>()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [devices, setDevices] = useState<Device[]>()
  const close = () => { setDialog(undefined); setCurrent(''); setNext(''); setBusy(false) }

  useEffect(() => { fetchHasPassword().then(setHasPassword).catch(() => {}) }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await changePassword(current, next)
      toast('Password changed. Other devices are signed out.')
      close()
    } catch (e) {
      toast(said(e))
      setBusy(false)
    }
  }

  function openDevices() {
    setDevices(undefined)
    setDialog('devices')
    fetchDevices().then(setDevices).catch((e) => { toast(said(e)); close() })
  }

  async function remove(id: string) {
    try {
      await signOutDevice(id)
      setDevices((list) => list?.filter((d) => d.id !== id))
    } catch (e) {
      toast(said(e))
    }
  }

  return (
    <section aria-label="Sign-in">
      {hasPassword && (
        <div className="toggle-row">
          <div><strong>Password</strong><p className="muted">Changing it signs out your other devices.</p></div>
          <button className="button" onClick={() => setDialog('password')}>Change</button>
        </div>
      )}
      <div className="toggle-row">
        <div><strong>Signed-in devices</strong><p className="muted">See where your account is open.</p></div>
        <button className="button" onClick={openDevices}>View</button>
      </div>

      {dialog === 'password' && (
        <Modal title="Change password" onClose={close}>
          <form onSubmit={submit}>
            <label className="delete-confirm">Current password<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
            <label className="delete-confirm">New password (at least 8 characters)<input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} /></label>
            <div className="row">
              <button type="button" className="button grow" onClick={close}>Cancel</button>
              <button type="submit" className="button primary grow" disabled={!current || next.length < 8 || busy}>Change password</button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === 'devices' && (
        <Modal title="Signed-in devices" onClose={close}>
          {!devices && <Loading size={40} />}
          <ul className="list">
            {devices?.map((d) => (
              <li key={d.id} className="row person">
                <span className="grow"><strong>{d.device}</strong><br /><span className="muted">{d.current ? 'This device' : `Signed in ${timeAgoLong(d.signedInAt)}`}</span></span>
                {!d.current && <button className="button" onClick={() => void remove(d.id)}>Sign out</button>}
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </section>
  )
}
