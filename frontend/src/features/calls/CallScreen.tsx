// The full-screen view of a call: ringing, talking, mute and hang up.
import { useEffect, useState } from 'react'
import { Mic, MicOff, Phone, PhoneOff } from 'lucide-react'
import Avatar from '../../shared/components/Avatar'
import { useApp } from '../../shared/store/appStore'
import { accept, checkCall, hangUp, toggleMute, useCall } from '../../shared/services/call'
import './calls.css'

// The ring is made by the browser itself, so there is no sound file to load.
function useRing(phase: string) {
  useEffect(() => {
    if (phase !== 'incoming' && phase !== 'calling') return
    const context = new AudioContext()
    const beep = (at: number, pitch: number) => {
      const tone = new OscillatorNode(context, { frequency: pitch })
      const volume = new GainNode(context, { gain: 0 })
      volume.gain.setTargetAtTime(phase === 'incoming' ? 0.22 : 0.06, context.currentTime + at, 0.02)
      volume.gain.setTargetAtTime(0, context.currentTime + at + 0.32, 0.05)
      tone.connect(volume).connect(context.destination)
      tone.start(context.currentTime + at)
      tone.stop(context.currentTime + at + 0.6)
    }
    const ring = () => {
      void context.resume().catch(() => {})
      if (phase === 'incoming') { beep(0, 660); beep(0.4, 880); navigator.vibrate?.([300, 100, 300]) }
      else beep(0, 440)
    }
    ring()
    const timer = window.setInterval(ring, 2200)
    return () => { window.clearInterval(timer); navigator.vibrate?.(0); void context.close().catch(() => {}) }
  }, [phase])
}

function Clock({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return <>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</>
}

export default function CallScreen() {
  const { phase, peerId, peerName, muted, since } = useCall()
  const person = useApp((s) => s.data?.users.find((u) => u.id === peerId))
  useRing(phase)

  // Keeps the call alive and notices when the other side hangs up.
  useEffect(() => {
    void checkCall()
    const seen = () => { if (!document.hidden) void checkCall() }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])
  useEffect(() => {
    // Also asked while idle, in case the live notice from the server did not arrive.
    const timer = window.setInterval(() => { if (phase !== 'idle' || !document.hidden) void checkCall() }, phase === 'idle' ? 5000 : 2500)
    return () => window.clearInterval(timer)
  }, [phase])

  if (phase === 'idle') return null
  return (
    <div className="call-screen" role="dialog" aria-modal="true" aria-label={`Voice call with ${peerName}`}>
      <div className="call-who">
        <span className={phase === 'talking' ? 'call-face' : 'call-face ringing'}>
          {person ? <Avatar user={person} size={112} story="off" /> : <span className="call-initial">{peerName.charAt(0)}</span>}
        </span>
        <h2>{peerName}</h2>
        <p role="status">{phase === 'incoming' ? 'Incoming voice call' : phase === 'calling' ? 'Calling…' : phase === 'connecting' ? 'Connecting…' : <Clock since={since} />}</p>
      </div>
      <div className="call-actions">
        {phase === 'incoming' ? (
          <>
            <button type="button" className="call-button end" aria-label="Decline" onClick={() => void hangUp()}><PhoneOff size={28} /></button>
            <button type="button" className="call-button answer" aria-label="Accept" onClick={() => void accept()}><Phone size={28} /></button>
          </>
        ) : (
          <>
            {phase !== 'calling' && <button type="button" className="call-button" aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={muted} onClick={toggleMute}>{muted ? <MicOff size={26} /> : <Mic size={26} />}</button>}
            <button type="button" className="call-button end" aria-label="End call" onClick={() => void hangUp()}><PhoneOff size={28} /></button>
          </>
        )}
      </div>
    </div>
  )
}
