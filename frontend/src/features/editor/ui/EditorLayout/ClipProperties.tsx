// The settings of the selected clip. The preview changes while you move them.
import { Fragment } from 'react'
import { RotateCw } from 'lucide-react'
import { ENTRANCES, ENTRANCE_SECONDS, FILTERS, VIDEO_TRACK, TEXT_TRACK, STICKER_TRACK } from '../../logic/clips'
import { TEXT_COLORS, TEXT_FONTS } from '../../logic/engine'
import type { Clip, MediaKind } from '../../types/editor.types'

interface Props { clip: Clip; kind?: MediaKind; longestAt: (speed: number) => number; onChange: (clip: Clip) => void }

export default function ClipProperties({ clip, kind, longestAt, onChange }: Props) {
  // A faster clip is shorter, a slower one longer: the same part of the video plays.
  const speed = (value: number) => onChange({ ...clip, speed: value, duration: Math.min(longestAt(value), (clip.duration * clip.speed) / value) })
  const slider = (label: string, value: number, min: number, max: number, step: number, show: string, set: (v: number) => void) => (
    <label className="studio-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} />
      <output>{show}</output>
    </label>
  )
  const picture = clip.trackId === VIDEO_TRACK
  const seen = picture || clip.trackId === TEXT_TRACK || clip.trackId === STICKER_TRACK
  const heard = kind === 'video' || kind === 'audio'
  return (
    <>
      {heard && slider('Volume', clip.volume ?? 1, 0, 1, 0.05, `${Math.round((clip.volume ?? 1) * 100)}%`, (volume) => onChange({ ...clip, volume }))}
      {kind && kind !== 'image' && slider('Speed', clip.speed, 0.25, 2, 0.25, `${clip.speed}x`, speed)}
      {heard && (
        <div className="studio-filters" role="group" aria-label="Sound">
          <button type="button" aria-pressed={!!clip.soften} onClick={() => onChange({ ...clip, soften: !clip.soften })}>Fade sound in and out</button>
        </div>
      )}
      {picture && ([['Brightness', 'brightness'], ['Contrast', 'contrast'], ['Colour', 'saturation']] as const).map(([label, key]) => (
        <Fragment key={key}>{slider(label, clip[key] ?? 1, key === 'saturation' ? 0 : 0.5, key === 'saturation' ? 2 : 1.5, 0.05, `${Math.round((clip[key] ?? 1) * 100)}%`, (v) => onChange({ ...clip, [key]: v }))}</Fragment>
      ))}
      {picture && slider('Temperature', clip.warmth ?? 0, -1, 1, 0.1, `${Math.round((clip.warmth ?? 0) * 100)}`, (warmth) => onChange({ ...clip, warmth }))}
      {picture && slider('Blur', clip.blur ?? 0, 0, 1, 0.05, `${Math.round((clip.blur ?? 0) * 100)}%`, (blur) => onChange({ ...clip, blur }))}
      {picture && (
        <div className="studio-filters" role="group" aria-label="Effect">
          {([[undefined, 'No effect'], ['shake', 'Shake'], ['glitch', 'Glitch']] as const).map(([effect, label]) => (
            <button key={label} type="button" aria-pressed={clip.effect === effect} onClick={() => onChange({ ...clip, effect })}>{label}</button>
          ))}
        </div>
      )}
      {seen && slider('Opacity', clip.opacity, 0.1, 1, 0.05, `${Math.round(clip.opacity * 100)}%`, (opacity) => onChange({ ...clip, opacity }))}
      {seen && slider(picture ? 'Zoom' : 'Size', clip.scale, 0.3, 3, 0.1, `${clip.scale.toFixed(1)}x`, (scale) => onChange({ ...clip, scale }))}
      {seen && (
        <div className="studio-filters" role="group" aria-label="Entrance">
          {ENTRANCES.filter(([type]) => (type === 'dissolve' ? picture : type === 'type' ? clip.trackId === TEXT_TRACK : true)).map(([type, label]) => (
            <button key={type} type="button" aria-pressed={(clip.transitionIn?.type ?? 'none') === type}
              onClick={() => onChange({ ...clip, transitionIn: { type, duration: type === 'none' ? 0 : ENTRANCE_SECONDS } })}>
              {type === 'none' ? 'No entrance' : label}
            </button>
          ))}
        </div>
      )}
      {picture && (
        <div className="studio-filters" role="group" aria-label="Crop and rotate">
          <button type="button" onClick={() => onChange({ ...clip, rotation: (clip.rotation + 90) % 360 })}><RotateCw size={14} aria-hidden="true" /> Rotate</button>
          <button type="button" aria-pressed={!!clip.fill} onClick={() => onChange({ ...clip, fill: !clip.fill })}>Crop to fill</button>
          <button type="button" aria-pressed={!!clip.flip} onClick={() => onChange({ ...clip, flip: !clip.flip })}>Flip</button>
          <button type="button" onClick={() => onChange({ ...clip, x: 0, y: 0, scale: 1, rotation: 0, fill: false, flip: false, brightness: 1, contrast: 1, saturation: 1, warmth: 0, blur: 0, effect: undefined })}>Reset</button>
        </div>
      )}
      {picture && (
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

export function TextStyle({ clip, onChange }: { clip: Clip; onChange: (clip: Clip) => void }) {
  return (
    <>
      <div className="studio-filters" role="group" aria-label="Font">
        {Object.entries(TEXT_FONTS).map(([name, font]) => (
          <button key={name} type="button" aria-pressed={(clip.font ?? 'Bold') === name} style={{ font: font.replace('{size}', '14') }} onClick={() => onChange({ ...clip, font: name })}>{name}</button>
        ))}
      </div>
      <div className="studio-filters" role="group" aria-label="Background">
        <button type="button" aria-pressed={!!clip.plate} onClick={() => onChange({ ...clip, plate: !clip.plate })}>Background box</button>
        <button type="button" aria-pressed={!!clip.stroke} onClick={() => onChange({ ...clip, stroke: !clip.stroke })}>Outline</button>
        <button type="button" aria-pressed={clip.shadow !== false} onClick={() => onChange({ ...clip, shadow: clip.shadow === false })}>Shadow</button>
        {(['left', 'center', 'right'] as const).map((align) => (
          <button key={align} type="button" aria-pressed={(clip.align ?? 'center') === align} onClick={() => onChange({ ...clip, align })}>{align[0].toUpperCase() + align.slice(1)}</button>
        ))}
      </div>
      <div className="studio-colors" role="group" aria-label="Text color">
        {TEXT_COLORS.map((color) => (
          <button key={color} type="button" aria-label={`Color ${color}`} aria-pressed={(clip.color ?? '#ffffff') === color} style={{ background: color }} onClick={() => onChange({ ...clip, color })} />
        ))}
      </div>
    </>
  )
}
