import { useCallback, useRef, useState } from 'react'
import { useEditorStore } from '../../store/editorStore'
import { timeToX, xToTime, clamp } from './timelineHelpers'

const PX_PER_SEC = 60
const TRACK_HEIGHT = 60

export default function Timeline() {
  const project = useEditorStore((state) => state.project)
  const selectedClipId = useEditorStore((state) => state.selectedClipId)
  const selectClip = useEditorStore((state) => state.selectClip)
  const moveClip = useEditorStore((state) => state.moveClip)
  const removeClip = useEditorStore((state) => state.removeClip)
  const setClipProperty = useEditorStore((state) => state.setClipProperty)

  const containerRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<{ clipId: string; startPx: number; startSec: number } | null>(null)
  const [trimming, setTrimming] = useState<{ clipId: string; edge: 'left' | 'right'; startSec: number; startDur: number } | null>(null)

  const totalDuration = project
    ? Math.max(
        project.duration,
        ...project.clips.map((c) => c.start + c.duration),
        0
      )
    : 0

  const handleMouseDownDrag = useCallback(
    (clipId: string, e: React.MouseEvent) => {
      e.stopPropagation()
      selectClip(clipId)
      const clip = project?.clips.find((c) => c.id === clipId)
      if (!clip) return
      setDragging({ clipId, startPx: e.clientX, startSec: clip.start })
    },
    [project, selectClip]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!project) return
      if (dragging) {
        const dx = e.clientX - dragging.startPx
        const newStart = clamp(dragging.startSec + xToTime(dx, PX_PER_SEC), 0, 10000)
        moveClip(dragging.clipId, { start: newStart })
      }
      if (trimming) {
        const clip = project.clips.find((c) => c.id === trimming.clipId)
        if (!clip) return
        const dx = e.clientX - (trimming as any).startPx
        // simple: trim right edge duration
        if (trimming.edge === 'right') {
          const newDur = clamp(trimming.startDur + xToTime(dx, PX_PER_SEC), 0.1, 10000)
          setClipProperty(trimming.clipId, { duration: newDur })
        } else {
          const newOffset = clamp(trimming.startSec + xToTime(dx, PX_PER_SEC), 0, 10000)
          // adjust start + offset + duration
          const delta = newOffset - trimming.startSec
          setClipProperty(trimming.clipId, {
            start: clip.start + delta,
            offset: clip.offset + delta,
            duration: Math.max(0.1, clip.duration - delta),
          })
        }
      }
    },
    [project, dragging, trimming, moveClip, setClipProperty]
  )

  const handleMouseUp = useCallback(() => {
    setDragging(null)
    setTrimming(null)
  }, [])

  const handleSplit = useCallback(() => {
    if (!project || !selectedClipId) return
    const clip = project.clips.find((c) => c.id === selectedClipId)
    if (!clip) return
    const mid = clip.start + clip.duration / 2
    // split into two
    const first = { ...clip, duration: clip.duration / 2 }
    const second = {
      ...clip,
      id: crypto.randomUUID(),
      start: mid,
      offset: clip.offset + clip.duration / 2,
      duration: clip.duration / 2,
    }
    removeClip(clip.id)
    useEditorStore.getState().addClip(first)
    useEditorStore.getState().addClip(second)
  }, [project, selectedClipId, removeClip])

  if (!project) return <p>Loading timeline…</p>

  return (
    <div
      className="timeline"
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <div className="timeline-toolbar">
        <button className="button" onClick={handleSplit} disabled={!selectedClipId}>
          Split
        </button>
        <span className="timeline-info">
          {project.clips.length} clip(s) · {totalDuration.toFixed(1)}s
        </span>
      </div>
      <div className="timeline-tracks" style={{ width: Math.max(600, totalDuration * PX_PER_SEC + 100) }}>
        {project.tracks.map((track) => (
          <div key={track.id} className="timeline-track-row" style={{ height: TRACK_HEIGHT }}>
            <div className="track-label">{track.name}</div>
            <div className="track-clips">
              {project.clips
                .filter((c) => c.trackId === track.id)
                .map((clip) => {
                  const asset = project.assets.find((a) => a.id === clip.assetId)
                  return (
                    <div
                      key={clip.id}
                      className={`clip-block clip-${track.kind} ${selectedClipId === clip.id ? 'selected' : ''}`}
                      style={{
                        left: timeToX(clip.start, PX_PER_SEC),
                        width: Math.max(8, clip.duration * PX_PER_SEC),
                        top: 4,
                        height: TRACK_HEIGHT - 8,
                      }}
                      onMouseDown={(e) => handleMouseDownDrag(clip.id, e)}
                    >
                      <span className="clip-label">{asset?.name ?? 'Clip'}</span>
                      <div
                        className="clip-trim clip-trim-left"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          selectClip(clip.id)
                          setTrimming({ clipId: clip.id, edge: 'left', startSec: clip.offset, startDur: clip.duration })
                          ;(trimming as any).startPx = e.clientX
                        }}
                      />
                      <div
                        className="clip-trim clip-trim-right"
                        onMouseDown={(e) => {
                          e.stopPropagation()
                          selectClip(clip.id)
                          setTrimming({ clipId: clip.id, edge: 'right', startSec: clip.offset, startDur: clip.duration })
                          ;(trimming as any).startPx = e.clientX
                        }}
                      />
                    </div>
                  )
                })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
