// Settings: theme, playback preferences and local data. Everything here is stored on this device only.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import AccountSafety from './AccountSafety'
import Notifications from './Notifications'
import Preferences from './Preferences'
import SignInSecurity from './SignInSecurity'
import Switch from './Switch'
import LegalLinks from '../legal/LegalLinks'
import Modal from '../../shared/components/Modal'
import Tabs from '../../shared/components/Tabs'
import { toast } from '../../shared/components/toast'
import { useApp } from '../../shared/store/appStore'
import { useAuth } from '../../shared/store/authStore'
import { useUiStore } from '../../shared/store/uiStore'

export default function SettingsPage() {
  const { autoplay, sound, theme, setPref, setTheme } = useUiStore()
  const names = { system: 'System', light: 'Light', dark: 'Dark' } as const
  const options = ['System', 'Light', 'Dark'] as const
  const [confirm, setConfirm] = useState(false)
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const isPrivate = useApp((s) => s.isPrivate)
  const setPrivate = useApp((s) => s.setPrivate)

  async function leave() {
    const problem = await signOut()
    if (problem) toast(problem)
  }

  function clearData() {
    localStorage.removeItem('hopomo-local')
    location.href = '/'
  }

  return (
    <div className="page">
      <div className="title-row">
        <button className="icon-button" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft size={22} /></button>
        <h1 className="grow">Settings</h1>
      </div>
      <section aria-label="Account">
        <div className="toggle-row">
          {user ? (
            <>
              <div><strong>{user.displayName}</strong><p className="muted">@{user.username}{user.email ? ` · ${user.email}` : ''}</p></div>
              <button className="button" onClick={() => void leave()}>Sign out</button>
            </>
          ) : (
            <>
              <div><strong>Browsing as a guest</strong><p className="muted">Sign in to use your own account.</p></div>
              <button className="button primary" onClick={() => navigate('/welcome')}>Sign in</button>
            </>
          )}
        </div>
      </section>
      {user && (
        <section aria-label="Privacy">
          <Switch label="Private Signature" hint="Only followers you accept can see your posts." checked={isPrivate}
            onChange={(v) => void setPrivate(v).catch(() => toast('Could not save. Check your connection.'))} />
        </section>
      )}
      <Notifications userId={user?.id} />
      {user && <Preferences />}
      {user && <SignInSecurity />}
      {user && <AccountSafety />}
      {user?.role === 'admin' && (
        <section aria-label="Moderation">
          <div className="toggle-row">
            <div><strong>Moderation</strong><p className="muted">Reports, posts and accounts.</p></div>
            <button className="button" onClick={() => navigate('/admin')}>Open</button>
          </div>
        </section>
      )}
      <section aria-label="Appearance" className="appearance">
        <strong>Theme</strong>
        <Tabs label="Theme" options={options} value={names[theme]} variant="pills" onChange={(v) => setTheme(v.toLowerCase() as 'system' | 'light' | 'dark')} />
      </section>
      <section aria-label="Snips">
        <Switch label="Autoplay Snips" hint="Snips start playing when they are on screen." checked={autoplay} onChange={(v) => setPref('autoplay', v)} />
        <Switch label="Play Snips with sound" hint="Off keeps Snips muted until you turn sound on." checked={sound} onChange={(v) => setPref('sound', v)} />
      </section>
      <section aria-label="Data on this device">
        <div className="toggle-row">
          <div><strong>Data saved on this device</strong><p className="muted">Likes, bookmarks, follows, posts and messages you made here.</p></div>
          <button className="button" onClick={() => setConfirm(true)}>Clear</button>
        </div>
      </section>
      <section aria-label="Help">
        <div className="toggle-row">
          <div><strong>Report a problem</strong><p className="muted">Something broken or unsafe? Write to us.</p></div>
          <a className="button" href="mailto:hopomo.official@gmail.com?subject=Hopomo%20problem">Email us</a>
        </div>
      </section>
      <LegalLinks />
      {confirm && (
        <Modal title="Clear data on this device?" onClose={() => setConfirm(false)}>
          <p>Everything you did in this preview will be removed. It cannot be undone.</p>
          <div className="row"><button className="button" onClick={() => setConfirm(false)}>Cancel</button><button className="button primary" onClick={clearData}>Clear data</button></div>
        </Modal>
      )}
    </div>
  )
}