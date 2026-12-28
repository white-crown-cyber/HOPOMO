// Blocked Signatures, signing out everywhere, and deleting the account.
import { useState } from 'react'
import Avatar from '../../shared/components/Avatar'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { deleteAccount, fetchBlocked, fetchHasPassword, signOutEverywhere, type BlockedPerson } from '../../shared/services/safetyApi'
import type { ApiPerson } from '../../shared/services/socialApi'
import { toUser } from '../../shared/store/remoteAuthors'
import { unblock } from '../safety/block'
import '../safety/safety.css'
import { Loading } from '../../shared/components/Loader'

const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')

// Start again from a clean page, so nothing of the old session stays in memory.
function startOver() {
  localStorage.removeItem('hopomo-local')
  location.assign('/')
}

export default function AccountSafety() {
  const [dialog, setDialog] = useState<'blocked' | 'everywhere' | 'delete'>()
  const [blocked, setBlocked] = useState<BlockedPerson[]>()
  const [needsPassword, setNeedsPassword] = useState(true)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => { setDialog(undefined); setConfirm(''); setBusy(false) }

  function openBlocked() {
    setBlocked(undefined)
    setDialog('blocked')
    fetchBlocked().then(setBlocked).catch((e) => { toast(said(e)); close() })
  }

  function openDelete() {
    fetchHasPassword().then((has) => { setNeedsPassword(has); setDialog('delete') }).catch((e) => toast(said(e)))
  }

  async function lift(person: BlockedPerson) {
    try {
      await unblock(person.id)
      setBlocked((list) => list?.filter((p) => p.id !== person.id))
    } catch (e) {
      toast(said(e))
    }
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    try {
      await action()
      startOver()
    } catch (e) {
      toast(said(e))
      setBusy(false)
    }
  }

  return (
    <section aria-label="Safety">
      <div className="toggle-row">
        <div><strong>Blocked Signatures</strong><p className="muted">See and unblock the people you blocked.</p></div>
        <button className="button" onClick={openBlocked}>View</button>
      </div>
      <div className="toggle-row">
        <div><strong>Sign out on all devices</strong><p className="muted">Use this if you lost a phone or someone else signed in.</p></div>
        <button className="button" onClick={() => setDialog('everywhere')}>Sign out all</button>
      </div>
      <div className="toggle-row">
        <div><strong>Delete account</strong><p className="muted">Removes your Signature, posts and messages forever.</p></div>
        <button className="button" onClick={openDelete}>Delete</button>
      </div>

      {dialog === 'blocked' && (
        <Modal title="Blocked Signatures" onClose={close}>
          {!blocked && <Loading size={40} />}
          {blocked?.length === 0 && <p className="muted">You have not blocked anyone.</p>}
          <ul className="list">
            {blocked?.map((p) => (
              <li key={p.id} className="row person">
                <Avatar user={toUser(p as ApiPerson)} size={40} />
                <span className="grow"><strong>{p.displayName}</strong> <span className="muted">@{p.username}</span></span>
                <button className="button" onClick={() => void lift(p)}>Unblock</button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {dialog === 'everywhere' && (
        <Modal title="Sign out on all devices?" onClose={close}>
          <p>Every phone and computer signed in to your account will be signed out, including this one.</p>
          <div className="row">
            <button className="button grow" onClick={close}>Cancel</button>
            <button className="button primary grow" disabled={busy} onClick={() => void run(signOutEverywhere)}>Sign out all</button>
          </div>
        </Modal>
      )}
      {dialog === 'delete' && (
        <Modal title="Delete your account?" onClose={close}>
          <p><strong>Warning:</strong> your Signature, posts, comments, messages and follows will be deleted forever. You cannot undo this.</p>
          <form onSubmit={(e) => { e.preventDefault(); if (confirm && !busy) void run(() => deleteAccount(confirm)) }}>
            <label className="delete-confirm">
              {needsPassword ? 'Enter your password to confirm' : 'Type your Signature ID to confirm'}
              <input type={needsPassword ? 'password' : 'text'} autoComplete={needsPassword ? 'current-password' : 'off'} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
            <div className="row">
              <button type="button" className="button grow" onClick={close}>Cancel</button>
              <button type="submit" className="button primary grow" disabled={!confirm || busy}>Delete forever</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
