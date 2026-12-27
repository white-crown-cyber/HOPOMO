import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useEditorStore } from '../../store/editorStore'
import { importMediaFiles } from '../../logic/mediaController'
import type { MediaAsset } from '../../types/editor.types'
import { hydrateDraft } from '../../store/editorStore'
import Timeline from './Timeline'
import ClipProperties from './ClipProperties'
import './editor-layout.css'

export default function EditorLayout() {
  const inputRef = useRef<HTMLInputElement>(null)
  const previewRef = useRef<HTMLVideoElement>(null)
  const [draftReady, setDraftReady] = useState(false)

  const project = useEditorStore((state) => state.project)
  const assets = project ? project.assets : []
  const selectedClipId = useEditorStore((state) => state.selectedClipId)
  const canUndo = useEditorStore((state) => state.canUndo)
  const canRedo = useEditorStore((state) => state.canRedo)
  const dirty = useEditorStore((state) => state.dirty)

  const addClip = useEditorStore((state) => state.addClip)
  const selectClip = useEditorStore((state) => state.selectClip)
  const setPlayback = useEditorStore((state) => state.setPlayback)
  const undo = useEditorStore((state) => state.undo)
  const redo = useEditorStore((state) => state.redo)

  // Initialize a default project on first load and hydrate any saved draft.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await hydrateDraft()
      if (cancelled) return
      setDraftReady(true)
      if (!useEditorStore.getState().project) {
        useEditorStore.setState({ project: {
          id: crypto.randomUUID(),
          name: 'Untitled project',
          width: 1080,
          height: 1920,
          fps: 30,
          aspectRatio: '9:16',
          duration: 0,
          backgroundColor: '#000000',
          tracks: [
            { id: 'track-video-1', name: 'Video', kind: 'video', locked: false, visible: true },
            { id: 'track-audio-1', name: 'Audio', kind: 'audio', locked: false, visible: true },
            { id: 'track-text-1', name: 'Text', kind: 'text', locked: false, visible: true },
            { id: 'track-overlay-1', name: 'Stickers', kind: 'overlay', locked: false, visible: true },
          ],
          clips: [],
          assets: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
          schemaVersion: 1,
        } })
      }
    })()
    return () => { cancelled = true }
  }, []) // once: running this again after every change would undo the change

  async function handleFiles(files: FileList | null) {
    if (!files) return
    await importMediaFiles(Array.from(files))
    setDraftReady(true)
  }

  function handleDragOver(event: React.DragEvent) {
    event.preventDefault()
  }

  async function handleDrop(event: React.DragEvent) {
    event.preventDefault()
    const files = event.dataTransfer.files
    if (files.length) await handleFiles(files)
  }

  function selectAsset(asset: MediaAsset) {
    selectClip(null)
    const video = previewRef.current
    if (!video) return
    video.pause()
    video.src = asset.url
    video.load()
    if (asset.kind === 'video' || asset.kind === 'audio') {
      void video.play().catch(() => { /* muted/autoplay restrictions */ })
    }
    setPlayback({ currentTime: 0, duration: asset.duration })
  }

  const durationDisplay = useCallback(() => {
    const total = project ? project.duration : 0
    const m = Math.floor(total / 60)
    const s = Math.floor(total % 60)
    const f = Math.floor((total % 1) * (project?.fps ?? 30))
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`
  }, [project])

  function addAssetToTimeline(asset: MediaAsset) {
    if (!project) return
    const videoTrack = project.tracks.find((t) => t.kind === 'video')
    const audioTrack = project.tracks.find((t) => t.kind === 'audio')
    const track = asset.kind === 'audio' ? audioTrack : videoTrack
    if (!track) return
    addClip({
      id: crypto.randomUUID(),
      assetId: asset.id,
      trackId: track.id,
      start: project.duration,
      offset: 0,
      duration: asset.duration || 5,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      speed: 1,
      filter: 'none',
      effects: [],
      keyframes: [],
      transitionIn: { type: 'none', duration: 0 },
      transitionOut: { type: 'none', duration: 0 },
    })
  }

  return (
    <section className="editor" onDragOver={handleDragOver} onDrop={handleDrop}>
      <header className="editor-topbar">
        <div className="editor-brand">
          <Link className="icon-button editor-back" to="/" aria-label="Back to Home"><ArrowLeft size={20} /></Link>
          <strong>Hopomo</strong><span className="editor-label"> / VIDEO STUDIO</span>
        </div>
        <div className="editor-actions">
          <button className="button" onClick={() => inputRef.current?.click()} disabled={!draftReady}>
            Import media
          </button>
          <button className="button" onClick={() => { undo() }} disabled={!canUndo}>
            Undo
          </button>
          <button className="button" onClick={() => { redo() }} disabled={!canRedo}>
            Redo
          </button>
          <button
            className="button"
            disabled={!project}
            onClick={() => {
              if (!project) return
              const track = project.tracks.find((t) => t.kind === 'text')
              if (!track) return
              addClip({
                id: crypto.randomUUID(),
                assetId: '',
                trackId: track.id,
                start: project.duration,
                offset: 0,
                duration: 3,
                x: 0,
                y: 0,
                scale: 1,
                rotation: 0,
                opacity: 1,
                speed: 1,
                filter: 'none',
                effects: [],
                keyframes: [],
                transitionIn: { type: 'none', duration: 0 },
                transitionOut: { type: 'none', duration: 0 },
              })
            }}
          >
            + Text
          </button>
          <button
            className="button"
            disabled={!project}
            onClick={() => {
              if (!project) return
              const track = project.tracks.find((t) => t.kind === 'overlay')
              if (!track) return
              addClip({
                id: crypto.randomUUID(),
                assetId: '',
                trackId: track.id,
                start: project.duration,
                offset: 0,
                duration: 3,
                x: 0,
                y: 0,
                scale: 1,
                rotation: 0,
                opacity: 1,
                speed: 1,
                filter: 'none',
                effects: [],
                keyframes: [],
                transitionIn: { type: 'none', duration: 0 },
                transitionOut: { type: 'none', duration: 0 },
              })
            }}
          >
            + Sticker
          </button>
          <button className="button primary" disabled={!project || dirty}>
            Export
          </button>
          <input
            ref={inputRef}
            hidden
            type="file"
            multiple
            accept="video/*,image/*,audio/*"
            onChange={(event) => {
              void handleFiles(event.target.files)
              event.target.value = ''
            }}
          />
        </div>
      </header>
      <div className="editor-workspace">
        <aside className="editor-sidebar">
          <h3>Media</h3>
          {project ? (
            <>
              <p>{assets.length ? `${assets.length} item(s) imported` : 'Import video, images or audio to begin.'}</p>
              <ul>
                {assets.map((asset) => (
                  <li
                    key={asset.id}
                    className={selectedClipId === asset.id ? 'selected' : ''}
                    onClick={() => {
                      addAssetToTimeline(asset)
                      selectAsset(asset)
                    }}
                  >
                    <img src={asset.thumbnail ?? asset.url} alt="" className="media-thumb" />
                    {asset.name}
                    {asset.duration > 0 ? (
                      <span className="media-duration">{formatTime(asset.duration)}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="drop-hint">Drag & drop files here</p>
            </>
          ) : (
            <p>Loading project…</p>
          )}
        </aside>
        <section className="preview-area">
          <div className="preview-screen">
            <video
              ref={previewRef}
              className="preview-video"
              playsInline
              muted
              onLoadedMetadata={(event) => {
                const target = event.target as HTMLVideoElement
                setPlayback({ duration: target.duration })
              }}
              onTimeUpdate={(event) => {
                const target = event.target as HTMLVideoElement
                setPlayback({ currentTime: target.currentTime })
              }}
              onEnded={() => setPlayback({ isPlaying: false })}
            />
            {!previewRef.current?.src && (
              <>
                <span>PREVIEW</span>
                <p>Select a media item to preview.</p>
              </>
            )}
          </div>
        </section>
        <aside className="properties-panel">
          <h3>Properties</h3>
          {selectedClipId ? (
            <ClipProperties selectedClipId={selectedClipId} />
          ) : (
            <p>Select an item to edit its settings.</p>
          )}
        </aside>
      </div>
      <section className="timeline-area">
        <div className="timeline-heading">
          <strong>Timeline</strong>
          <span className="timecode">{durationDisplay()}</span>
        </div>
        <Timeline />
        <div className="editor-status">
          {dirty ? 'Unsaved changes' : 'All saved'}
          {project ? ` · ${project.tracks.length} tracks, ${project.clips.length} clips` : ''}
        </div>
      </section>
    </section>
  )
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
