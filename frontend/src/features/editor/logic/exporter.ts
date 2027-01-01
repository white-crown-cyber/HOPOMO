// Makes the finished video inside the browser: the project is played once and recorded.
// It takes as long as the video itself, and the screen has to stay open meanwhile.
import { createEngine } from './engine'
import { end } from './clips'
import type { EditorProject } from '../types/editor.types'

export interface ExportedVideo { blob: Blob; duration: number; width: number; height: number; extension: 'mp4' | 'webm' }

const FORMATS = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']

export interface ExportChoice { quality: 720 | 1080; fps: 24 | 30 | 60; best: boolean }

export async function exportProject(project: EditorProject, choice: ExportChoice, onProgress: (done: number) => void, signal: AbortSignal): Promise<ExportedVideo> {
  const format = typeof MediaRecorder !== 'undefined' && FORMATS.find((f) => MediaRecorder.isTypeSupported(f))
  if (!format) throw new Error('This browser cannot make videos. Try the latest Chrome.')
  const { clips, assets } = project
  const duration = Math.max(0, ...clips.map(end))

  // The chosen number of pixels on the short side.
  const scale = choice.quality / Math.min(project.width, project.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(project.width * scale)
  canvas.height = Math.round(project.height * scale)
  const context = canvas.getContext('2d')!

  // Sound goes into the recording, not to the speaker.
  const audio = new AudioContext()
  const mix = audio.createMediaStreamDestination()
  const engine = createEngine(() => {}, (element) => {
    const gain = audio.createGain()
    audio.createMediaElementSource(element).connect(gain).connect(mix)
    return (volume) => { gain.gain.value = volume }
  })

  let recorder: MediaRecorder | undefined
  try {
    await engine.load(clips, assets)
    await audio.resume()
    engine.sync(clips, assets, 0, false)
    await new Promise((r) => setTimeout(r, 300))
    engine.draw(context, clips, assets, 0)

    const stream = canvas.captureStream(choice.fps)
    mix.stream.getAudioTracks().forEach((t) => stream.addTrack(t))
    recorder = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: (choice.quality === 1080 ? 7_000_000 : 3_500_000) * (choice.best ? 1.8 : 1) * (choice.fps === 60 ? 1.4 : 1), audioBitsPerSecond: 128_000 })
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    const stopped = new Promise<void>((resolve) => { recorder!.onstop = () => resolve() })
    recorder.start(250)

    await new Promise<void>((resolve, reject) => {
      const started = performance.now()
      const step = () => {
        if (signal.aborted) return reject(new DOMException('Cancelled', 'AbortError'))
        if (document.hidden) return reject(new Error('Keep this screen open while the video is being made.'))
        const time = (performance.now() - started) / 1000
        if (time >= duration) return resolve()
        engine.sync(clips, assets, time, true)
        engine.draw(context, clips, assets, time)
        onProgress(time / duration)
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    recorder.stop()
    await stopped
    const extension = format.startsWith('video/mp4') ? 'mp4' : 'webm'
    return { blob: new Blob(chunks, { type: `video/${extension}` }), duration, width: canvas.width, height: canvas.height, extension }
  } finally {
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    engine.close()
    void audio.close()
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
