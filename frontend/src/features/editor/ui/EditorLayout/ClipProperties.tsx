import { useEditorStore } from '../../store/editorStore'

const FILTERS = ['none', 'grayscale', 'sepia', 'invert', 'warm', 'cool', 'vivid']
const TRANSITIONS = ['none', 'fade', 'slide-left', 'slide-right', 'zoom']

export default function ClipProperties({ selectedClipId }: { selectedClipId: string }) {
  const project = useEditorStore((state) => state.project)
  const setClipProperty = useEditorStore((state) => state.setClipProperty)
  const clip = project?.clips.find((c) => c.id === selectedClipId)
  if (!clip) return <p>Selected clip not found.</p>

  const update = (patch: Partial<typeof clip>) => setClipProperty(clip.id, patch)

  return (
    <div className="clip-properties">
      <label>
        Speed
        <input
          type="range"
          min={0.25}
          max={2}
          step={0.25}
          value={clip.speed}
          onChange={(e) => update({ speed: Number(e.target.value) })}
        />
        <span>{clip.speed}x</span>
      </label>
      <label>
        Opacity
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={clip.opacity}
          onChange={(e) => update({ opacity: Number(e.target.value) })}
        />
        <span>{Math.round(clip.opacity * 100)}%</span>
      </label>
      <label>
        Scale
        <input
          type="range"
          min={0.1}
          max={3}
          step={0.1}
          value={clip.scale}
          onChange={(e) => update({ scale: Number(e.target.value) })}
        />
        <span>{clip.scale.toFixed(1)}</span>
      </label>
      <label>
        Filter
        <select value={clip.filter} onChange={(e) => update({ filter: e.target.value })}>
          {FILTERS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>
      <label>
        Transition in
        <select
          value={clip.transitionIn.type}
          onChange={(e) => update({ transitionIn: { type: e.target.value as any, duration: clip.transitionIn.duration } })}
        >
          {TRANSITIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label>
        Transition out
        <select
          value={clip.transitionOut.type}
          onChange={(e) => update({ transitionOut: { type: e.target.value as any, duration: clip.transitionOut.duration } })}
        >
          {TRANSITIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}