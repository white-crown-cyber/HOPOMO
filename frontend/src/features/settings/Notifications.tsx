import { useState, useSyncExternalStore } from 'react'
import Switch from './Switch'
import { toast } from '../../shared/components/toast'
import { install, installState, isInstalled, pushSupported, savedPush, turnOffPush, turnOnPush } from '../../shared/services/push'

export default function Notifications({ userId }: { userId?: string }) {
  const canInstall = useSyncExternalStore(installState.subscribe, installState.ready)
  const [on, setOn] = useState(() => savedPush()?.userId === userId && pushSupported() && Notification.permission === 'granted')
  const [preview, setPreview] = useState(() => savedPush()?.preview ?? true)
  const [busy, setBusy] = useState(false)
  const appleBrowser = /iPhone|iPad/.test(navigator.userAgent) && !isInstalled()

  async function change(next: boolean, words: boolean) {
    if (busy || !userId) return
    setBusy(true)
    try {
      if (next) await turnOnPush(userId, words)
      else await turnOffPush()
      setOn(next)
      setPreview(words)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Notifications could not be changed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="App and notifications">
      {!isInstalled() && (
        <div className="toggle-row">
          <div>
            <strong>Install Hopomo</strong>
            <p className="muted">{appleBrowser ? 'Tap Share in Safari, then Add to Home Screen.' : canInstall ? 'Open it from your home screen, like any app.' : 'Open the browser menu, then choose Install app or Add to Home screen.'}</p>
          </div>
          {canInstall && <button className="button primary" onClick={() => void install()}>Install</button>}
        </div>
      )}
      {userId && pushSupported() && (
        <>
          <Switch label="Notifications on this device" hint="Messages, mentions, followers, likes and comments." checked={on}
            onChange={(v) => void change(v, preview)} />
          {on && <Switch label="Show what was written" hint="Off keeps the words of messages and comments off your lock screen." checked={preview}
            onChange={(v) => void change(true, v)} />}
        </>
      )}
    </section>
  )
}
