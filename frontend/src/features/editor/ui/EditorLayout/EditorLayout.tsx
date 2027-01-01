// Hopomo Studio: preview on top, timeline in the middle, tools at the bottom. Made for a phone first.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera as CameraIcon, Check, Copy, Mic, Square, Pause, Play, Plus, Redo2, Scissors, SlidersHorizontal, Smile, Trash2, Volume2, VolumeX, Type, Undo2, X, type LucideIcon } from 'lucide-react'
import { toast } from '../../../../shared/components/toast'
import { EMOJI } from '../../../../shared/components/emojiSet'
import { hydrateDraft, useEditorStore } from '../../store/editorStore'
import { importMediaFile } from '../../logic/mediaController'
import { sizes } from '../../logic/engine'
import ExportSheet from './ExportSheet'
import Camera from '../../../../shared/components/camera/Camera'
import { useRecorder } from './useRecorder'
import { appendMedia, duplicate, end, AUDIO_TRACK, longest, newClip, pack, splitAt, PICTURE_SECONDS, ENTRANCE_SECONDS, STICKER_TRACK, TEXT_TRACK } from '../../logic/clips'
import type { Clip } from '../../types/editor.types'
import ClipProperties, { TextStyle } from './ClipProperties'
import Preview from './Preview'
import Timeline from './Timeline'
import './editor-layout.css'

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// The open panel works on a copy of one clip; the tick keeps it, the cross throws it away.
type Panel = { kind: 'adjust' | 'text' | 'sticker'; clip: Clip }

export default function EditorLayout({ onReady }: { onReady: () => void }) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const project = useEditorStore((s) => s.project)
  const selected = useEditorStore((s) => s.selectedClipId)
  const select = useEditorStore((s) => s.selectClip)
  const commit = useEditorStore((s) => s.commit)
  const { canUndo, canRedo, undo, redo } = useEditorStore()
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [panel, setPanel] = useState<Panel>()
  const [exporting, setExporting] = useState(false)
  const [camera, setCamera] = useState(false)
  const voiceStart = useRef(0)
  const voice = useRecorder((file) => void addVoice(file))
  const updateProject = useEditorStore((st) => st.updateProject)
  // Seconds into the short replay that shows a newly chosen entrance.
  const [replay, setReplay] = useState<number>()
  const chosen = panel?.clip.transitionIn?.type
  const before = useRef(chosen)
  useEffect(() => {
    const changed = before.current !== undefined && chosen !== before.current
    before.current = chosen
    if (!changed || chosen === 'none') return
    const started = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const passed = Math.max(0, now - started) / 1000
      if (passed > ENTRANCE_SECONDS) return setReplay(undefined)
      setReplay(passed)
      frame = requestAnimationFrame(step)
    })
    return () => { cancelAnimationFrame(frame); setReplay(undefined) }
  }, [chosen])

  // Open the saved draft once, or start an empty project.
  useEffect(() => {
    let cancelled = false
    void hydrateDraft().then(() => {
      if (cancelled || useEditorStore.getState().project) return
      const track = (id: string, name: string, kind: 'video' | 'audio' | 'text' | 'overlay') => ({ id, name, kind, locked: false, visible: true })
      useEditorStore.setState({ project: {
        id: crypto.randomUUID(), name: 'Untitled project', width: 1080, height: 1920, fps: 30, aspectRatio: '9:16',
        duration: 0, backgroundColor: '#000000', clips: [], assets: [], createdAt: Date.now(), updatedAt: Date.now(), schemaVersion: 1,
        tracks: [track('track-video-1', 'Video', 'video'), track('track-audio-1', 'Audio', 'audio'), track('track-text-1', 'Text', 'text'), track('track-overlay-1', 'Stickers', 'overlay')],
      } })
    })
    return () => { cancelled = true }
  }, [])

  // Tells the intro that the draft is open and the screen can be shown.
  const opened = !!project
  useEffect(() => { if (opened) onReady() }, [opened, onReady])

  const clips = project?.clips ?? []
  const assets = project?.assets ?? []
  const total = Math.max(0, ...clips.map(end))
  const clip = clips.find((c) => c.id === selected)
  // While a panel is open the preview shows its copy.
  const previewed = !panel ? clips : clips.some((c) => c.id === panel.clip.id) ? clips.map((c) => (c.id === panel.clip.id ? panel.clip : c)) : [...clips, panel.clip]

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const passed = (now - last) / 1000
      last = now
      setTime((t) => Math.min(total, t + passed))
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, total])
  useEffect(() => { if (playing && time >= total) setPlaying(false) }, [playing, time, total])
  useEffect(() => { if (time > total) setTime(total) }, [time, total])

  // The recording ends with the video.
  useEffect(() => { if (voice.recording && total > 0 && time >= total) voice.finish() }, [voice.recording, time, total])

  function play() {
    if (!total) return
    if (!playing && time >= total - 0.05) setTime(0)
    select(null)
    setPlaying(!playing)
  }

  async function add(files: File[]) {
    setBusy(true)
    // One at a time: the file readers are shared.
    const added = []
    for (const file of files) {
      const asset = await importMediaFile(file).catch(() => null)
      if (asset) added.push(asset)
    }
    const now = useEditorStore.getState().project
    if (now && added.length) commit(appendMedia(now, added), [...now.assets, ...added])
    if (added.length < files.length) toast('Some files could not be opened')
    setBusy(false)
  }

  // The voice goes on the sound row, where recording began.
  async function addVoice(file: File) {
    setPlaying(false)
    const asset = await importMediaFile(file).catch(() => null)
    const now = useEditorStore.getState().project
    if (!asset || !now || !asset.duration) return toast('The recording could not be saved')
    const added = newClip(AUDIO_TRACK, voiceStart.current, asset.duration, { assetId: asset.id })
    commit([...now.clips, added], [...now.assets, asset])
    select(added.id)
    setTime(voiceStart.current)
  }

  async function record() {
    select(null)
    setPlaying(false)
    const from = total && time >= total - 0.05 ? 0 : time
    voiceStart.current = from
    setTime(from)
    if (await voice.begin()) setPlaying(total > 0)
  }

  function copy() {
    const next = clip && duplicate(clips, clip.id)
    if (!next) return
    commit(next.clips)
    select(next.id)
  }

  function open(kind: Panel['kind'], existing?: Clip) {
    setPlaying(false)
    const track = kind === 'sticker' ? STICKER_TRACK : TEXT_TRACK
    setPanel({ kind, clip: existing ?? newClip(track, time, PICTURE_SECONDS, { text: '', y: kind === 'text' ? 0.3 : 0 }) })
  }

  function keep(next = panel?.clip) {
    if (!panel || !next) return
    const exists = clips.some((c) => c.id === next.id)
    // Text and stickers without content are not kept.
    if (next.text !== undefined && !next.text.trim()) { if (exists) commit(clips.filter((c) => c.id !== next.id)) }
    else commit(pack(exists ? clips.map((c) => (c.id === next.id ? next : c)) : [...clips, next]))
    select(next.id)
    setPanel(undefined)
  }

  function split() {
    const next = clip && splitAt(clips, clip.id, time)
    if (next) commit(next)
    else toast('Move the line inside the clip, then split')
  }

  function remove() {
    if (!clip) return
    commit(pack(clips.filter((c) => c.id !== clip.id)))
    select(null)
  }

  const tool = (label: string, Icon: LucideIcon, run: () => void, danger = false) => (
    <button type="button" className={danger ? 'studio-tool danger' : 'studio-tool'} onClick={run} disabled={!project || busy}>
      <Icon size={22} aria-hidden="true" />{label}
    </button>
  )
  const written = clip?.trackId === TEXT_TRACK
  const sticker = clip?.trackId === STICKER_TRACK

  return (
    <section className="studio" aria-label="Hopomo Studio" onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); void add(Array.from(e.dataTransfer.files)) }}>
      <header className="studio-top">
        <button type="button" className="icon-button" aria-label="Close Studio" onClick={() => navigate('/')}><X size={22} /></button>
        <h1>Hopomo Studio</h1>
        <button type="button" className="button primary" disabled={!total || voice.recording} onClick={() => { setPlaying(false); setExporting(true) }}>Export</button>
      </header>

      <div className="studio-stage">
        {total || panel ? <Preview clips={previewed} assets={assets} time={panel ? (replay === undefined ? Math.max(time, panel.clip.start) : panel.clip.start + replay) : time} playing={playing}
            moving={playing || replay !== undefined}
            width={project?.width ?? 720} height={project?.height ?? 1280} selected={panel?.clip.id ?? selected}
            onSelect={(id) => { if (!panel) { setPlaying(false); select(id) } }}
            onMove={(moved) => (panel ? setPanel({ ...panel, clip: moved }) : commit(clips.map((c) => (c.id === moved.id ? moved : c))))} /> : (
          <button type="button" className="studio-empty" onClick={() => input.current?.click()} disabled={!project || busy}>
            <Plus size={32} aria-hidden="true" />
            <strong>{busy ? 'Opening…' : 'Add a video or photo'}</strong>
          </button>
        )}
      </div>

      <div className="studio-transport">
        <span className="studio-time">{clock(time)} <small>/ {clock(total)}</small></span>
        <button type="button" className="icon-button studio-play" aria-label={playing ? 'Pause' : 'Play'} onClick={play} disabled={!total || voice.recording}>
          {playing ? <Pause size={22} /> : <Play size={22} />}
        </button>
        <span className="studio-history">
          <button type="button" className="studio-ratio" aria-label="Video shape" disabled={!project} onClick={() => {
            const next = sizes[(sizes.findIndex((z) => z.width === project!.width && z.height === project!.height) + 1) % sizes.length]
            updateProject({ width: next.width, height: next.height })
          }}>{sizes.find((z) => z.width === project?.width && z.height === project?.height)?.label ?? '9:16'}</button>
          <button type="button" className="icon-button" aria-label="Undo" onClick={() => { setPanel(undefined); undo() }} disabled={!canUndo}><Undo2 size={20} /></button>
          <button type="button" className="icon-button" aria-label="Redo" onClick={() => { setPanel(undefined); redo() }} disabled={!canRedo}><Redo2 size={20} /></button>
        </span>
      </div>

      {panel ? (
        <div className="studio-panel">
          <header>
            <button type="button" className="icon-button" aria-label="Cancel" onClick={() => setPanel(undefined)}><X size={20} /></button>
            <strong>{panel.kind === 'adjust' ? 'Adjust' : panel.kind === 'text' ? 'Text' : 'Sticker'}</strong>
            <button type="button" className="icon-button" aria-label="Done" onClick={() => keep()}><Check size={20} /></button>
          </header>
          {panel.kind === 'adjust' && (
            <ClipProperties clip={panel.clip} kind={assets.find((a) => a.id === panel.clip.assetId)?.kind} onChange={(next) => setPanel({ ...panel, clip: next })}
              longestAt={(speed) => longest({ ...panel.clip, speed }, assets.find((a) => a.id === panel.clip.assetId))} />
          )}
          {panel.kind === 'text' && (
            <input className="input" autoFocus aria-label="Text on the video" placeholder="Write on your video" maxLength={120} value={panel.clip.text ?? ''}
              onChange={(e) => setPanel({ ...panel, clip: { ...panel.clip, text: e.target.value } })} onKeyDown={(e) => { if (e.key === 'Enter') keep() }} />
          )}
          {panel.kind === 'text' && <TextStyle clip={panel.clip} onChange={(next) => setPanel({ ...panel, clip: next })} />}
          {panel.kind === 'sticker' && (
            <div className="studio-emoji">
              {EMOJI.map(([name, code]) => <button key={code} type="button" aria-label={name} onClick={() => keep({ ...panel.clip, text: String.fromCodePoint(code) })}>{String.fromCodePoint(code)}</button>)}
            </div>
          )}
        </div>
      ) : (
        <>
          <Timeline clips={clips} assets={assets} time={time} selected={selected} onSelect={select} onChange={commit}
            onSeek={(t) => { setPlaying(false); setTime(t) }} onAdd={() => input.current?.click()}
            onJoin={(c) => { select(c.id); setTime(c.start); open('adjust', c) }} />
          <nav className="studio-tools" aria-label="Tools">
            {voice.recording ? tool('Stop', Square, () => { setPlaying(false); voice.finish() }, true) : clip ? (
              <>
                {tool('Split', Scissors, split)}
                {tool('Copy', Copy, copy)}
                {written && tool('Edit text', Type, () => open('text', clip))}
                {tool('Adjust', SlidersHorizontal, () => { setTime(Math.min(Math.max(time, clip.start), end(clip) - 0.05)); open('adjust', clip) })}
                {!written && !sticker && tool(clip.volume === 0 ? 'Unmute' : 'Mute', clip.volume === 0 ? VolumeX : Volume2,
                  () => commit(clips.map((c) => (c.id === clip.id ? { ...c, volume: c.volume === 0 ? 1 : 0 } : c))))}
                {sticker && tool('Change', Smile, () => open('sticker', clip))}
                {tool('Delete', Trash2, remove, true)}
                {tool('Done', Check, () => select(null))}
              </>
            ) : (
              <>
                {tool('Media', Plus, () => input.current?.click())}
                {tool('Camera', CameraIcon, () => { setPlaying(false); setCamera(true) })}
                {tool('Voice', Mic, () => void record())}
                {tool('Text', Type, () => open('text'))}
                {tool('Sticker', Smile, () => open('sticker'))}
              </>
            )}
          </nav>
        </>
      )}

      {camera && <Camera onShot={(file) => { setCamera(false); void add([file]) }} onClose={() => setCamera(false)} />}

      {exporting && project && <ExportSheet project={project} onClose={() => setExporting(false)} />}

      <input ref={input} hidden type="file" multiple accept="video/*,image/*,audio/*"
        onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void add(files) }} />
    </section>
  )
}
