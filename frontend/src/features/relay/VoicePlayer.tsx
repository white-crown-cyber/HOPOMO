// A voice message drawn as one signature-like line that inks itself in as it plays.
import { useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { toast } from '../../shared/components/toast'
import './voice.css'

const LINE = 'M2 20 C9 20 10 7 15 9 S17 32 23 30 S30 8 36 11 S40 27 47 24 S54 14 59 17 S66 33 72 27 S77 5 84 9 S88 26 96 24 S106 13 112 18 S122 27 128 20 S134 17 138 19'

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export default function VoicePlayer({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const done = length ? Math.min(1, time / length) : 0

  function toggle() {
    const player = audio.current
    if (!player) return
    if (!player.paused) return player.pause()
    // One voice message at a time.
    document.querySelectorAll('audio').forEach((other) => { if (other !== player) other.pause() })
    player.play().catch(() => toast('This voice message could not be played.'))
  }

  function seek(value: number) {
    if (!audio.current || !length) return
    audio.current.currentTime = value * length
    setTime(value * length)
  }

  return (
    <div className="voice">
      <audio
        ref={audio} src={src} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => setTime(0)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setLength(d) }}
      />
      <button type="button" className="voice-play" aria-label={playing ? 'Pause voice message' : 'Play voice message'} onClick={toggle}>
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
      </button>
      <span className="voice-line">
        <svg viewBox="0 0 140 40" preserveAspectRatio="none" aria-hidden="true">
          <path className="voice-track" d={LINE} />
          <path className="voice-ink" d={LINE} style={{ clipPath: `inset(-10% ${100 - done * 100}% -10% 0)` }} />
        </svg>
        <input type="range" min={0} max={1} step={0.01} value={done} aria-label="Position in voice message" onChange={(e) => seek(Number(e.target.value))} />
      </span>
      <small>{clock(playing || time ? time : length)}</small>
    </div>
  )
}
