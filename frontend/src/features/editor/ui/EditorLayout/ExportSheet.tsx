// Makes the video, then offers to download it or post it to Hopomo.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { downloadBlob, exportProject, type ExportChoice, type ExportedVideo } from '../../logic/exporter'
import { MAX_VIDEO_MB, MAX_VIDEO_SECONDS } from '../../../../shared/services/mediaApi'
import { usePendingVideo } from '../../../../shared/store/pendingVideo'
import type { EditorProject } from '../../types/editor.types'

export default function ExportSheet({ project, onClose }: { project: EditorProject; onClose: () => void }) {
  const navigate = useNavigate()
  const [done, setDone] = useState(0)
  const [video, setVideo] = useState<ExportedVideo & { url: string }>()
  const [error, setError] = useState('')
  const [choice, setChoice] = useState<ExportChoice>({ quality: 720, fps: 30, best: false })
  const [started, setStarted] = useState(false)

  useEffect(() => {
    if (!started) return
    const stop = new AbortController()
    let url = ''
    exportProject(project, choice, setDone, stop.signal)
      .then((result) => { if (!stop.signal.aborted) { url = URL.createObjectURL(result.blob); setVideo({ ...result, url }) } })
      .catch((e) => { if (!stop.signal.aborted) setError(e instanceof Error ? e.message : 'The video could not be made.') })
    return () => { stop.abort(); if (url) URL.revokeObjectURL(url) }
  }, [project, started])

  const options = <T,>(label: string, list: [string, T][], value: T, pick: (v: T) => void) => (
    <div className="studio-choice" role="group" aria-label={label}>
      <span>{label}</span>
      {list.map(([name, v]) => <button key={name} type="button" aria-pressed={v === value} onClick={() => pick(v)}>{name}</button>)}
    </div>
  )

  const tooLong = video && video.duration >= MAX_VIDEO_SECONDS + 1
  const tooBig = video && video.blob.size > MAX_VIDEO_MB * 1024 * 1024

  function post() {
    if (!video) return
    usePendingVideo.setState({ video: { file: video.blob, duration: Math.min(MAX_VIDEO_SECONDS, Math.floor(video.duration)), ratio: video.width / video.height } })
    navigate('/create/video')
  }

  return (
    <div className="studio-export" role="dialog" aria-label="Export">
      {error ? (
        <><p role="alert">{error}</p><button type="button" className="button" onClick={onClose}>Close</button></>
      ) : !started ? (
        <>
          {options('Quality', [['720p', 720 as const], ['1080p', 1080 as const]], choice.quality, (quality) => setChoice({ ...choice, quality }))}
          {options('Frames a second', [['24', 24 as const], ['30', 30 as const], ['60', 60 as const]], choice.fps, (fps) => setChoice({ ...choice, fps }))}
          {options('File', [['Smaller', false], ['Best', true]], choice.best, (best) => setChoice({ ...choice, best }))}
          <button type="button" className="button primary" onClick={() => setStarted(true)}>Make video</button>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
        </>
      ) : !video ? (
        <>
          <p>Making your video… {Math.round(done * 100)}%</p>
          <progress max={1} value={done} />
          <p className="muted">Keep this screen open. It takes about as long as the video.</p>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
        </>
      ) : (
        <>
          <video src={video.url} controls playsInline />
          <p className="muted">{Math.round(video.duration)} seconds · {(video.blob.size / 1024 / 1024).toFixed(1)} MB</p>
          {(tooLong || tooBig) && <p className="muted">To post on Hopomo, keep it under {MAX_VIDEO_SECONDS} seconds and {MAX_VIDEO_MB} MB.</p>}
          <button type="button" className="button primary" onClick={post} disabled={tooLong || tooBig}>Post to Hopomo</button>
          <button type="button" className="button" onClick={() => downloadBlob(video.blob, `hopomo-studio.${video.extension}`)}>Download</button>
          <button type="button" className="button" onClick={onClose}>Back to editing</button>
        </>
      )}
    </div>
  )
}
