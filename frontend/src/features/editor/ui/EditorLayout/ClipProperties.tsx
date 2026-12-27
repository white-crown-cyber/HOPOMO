// Speed, strength, size and filter of the selected clip. The preview changes while you move them.
import { FILTERS, VIDEO_TRACK } from '../../logic/clips'
import type { Clip } from '../../types/editor.types'

export default function ClipProperties({ clip, longestAt, onChange }: { clip: Clip; longestAt: (speed: number) => number; onChange: (clip: Clip) => void }) {
  // A faster clip is shorter, a slower one longer: the same part of the video plays.
  const speed = (value: number) => onChange({ ...clip, speed: value, duration: Math.min(longestAt(value), (clip.duration * clip.speed) / value) })
  const slider = (label: string, value: number, min: number, max: number, step: number, show: string, set: (v: number) => void) => (
    <label className="studio-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} />
      <output>{show}</output>
    </label>
  )
  return (
    <>
      {clip.trackId === VIDEO_TRACK && slider('Speed', clip.speed, 0.25, 2, 0.25, `${clip.speed}x`, speed)}
      {slider('Opacity', clip.opacity, 0.1, 1, 0.05, `${Math.round(clip.opacity * 100)}%`, (opacity) => onChange({ ...clip, opacity }))}
      {slider('Size', clip.scale, 0.3, 3, 0.1, `${clip.scale.toFixed(1)}x`, (scale) => onChange({ ...clip, scale }))}
      {clip.trackId === VIDEO_TRACK && (
        <div className="studio-filters" role="group" aria-label="Filter">
          {Object.keys(FILTERS).map((name) => (
            <button key={name} type="button" aria-pressed={clip.filter === name} onClick={() => onChange({ ...clip, filter: name })}>
              {name[0].toUpperCase() + name.slice(1)}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
