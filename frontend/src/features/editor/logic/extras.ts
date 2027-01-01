// Freeze frame, sound effects and subtitle files.
import { newClip, TEXT_TRACK } from './clips'
import type { Clip } from '../types/editor.types'

/** The picture of a video at one moment, as a photo file. */
export async function grabFrame(url: string, at: number): Promise<File> {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const wait = (type: string) => new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(type)), 8000)
    video.addEventListener(type, () => { clearTimeout(timer); resolve() }, { once: true })
  })
  const loaded = wait('loadeddata')
  video.src = url
  await loaded
  const seeked = wait('seeked')
  video.currentTime = Math.max(0.001, at)
  await seeked
  await new Promise((r) => setTimeout(r, 120))
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  canvas.getContext('2d')!.drawImage(video, 0, 0)
  video.removeAttribute('src')
  video.load()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  if (!blob) throw new Error('No picture')
  return new File([blob], 'Freeze frame.jpg', { type: 'image/jpeg' })
}

const RATE = 22050
// Each sound is a formula of the time, so there are no files to download or licence.
const SOUNDS: Record<string, [number, (t: number) => number]> = {
  Pop: [0.18, (t) => Math.sin(2 * Math.PI * (500 - 1600 * t) * t) * Math.exp(-t * 28)],
  Ding: [1.1, (t) => (Math.sin(2 * Math.PI * 1320 * t) + 0.5 * Math.sin(2 * Math.PI * 1980 * t)) * 0.5 * Math.exp(-t * 4)],
  Click: [0.08, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 120)],
  Whoosh: [0.7, (t) => (Math.random() * 2 - 1) * Math.sin((Math.PI * t) / 0.7) ** 3 * 0.6],
  Boom: [1, (t) => Math.sin(2 * Math.PI * (90 - 40 * t) * t) * Math.exp(-t * 4)],
  Beep: [0.25, (t) => Math.sin(2 * Math.PI * 880 * t) * Math.min(1, t * 100, (0.25 - t) * 100) * 0.6],
}
export const SOUND_NAMES = Object.keys(SOUNDS)

export function soundFile(name: string): { file: File; seconds: number } {
  const [seconds, wave] = SOUNDS[name]
  const count = Math.floor(seconds * RATE)
  const view = new DataView(new ArrayBuffer(44 + count * 2))
  const write = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  write(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); write(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  write(36, 'data'); view.setUint32(40, count * 2, true)
  for (let i = 0; i < count; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, wave(i / RATE))) * 30000, true)
  return { file: new File([view.buffer], `${name}.wav`, { type: 'audio/wav' }), seconds }
}

/** The lines of an .srt subtitle file as text clips. */
export function subtitles(text: string): Clip[] {
  const time = /(\d+):(\d\d):(\d\d)[,.](\d{1,3})\s*-->\s*(\d+):(\d\d):(\d\d)[,.](\d{1,3})/
  const seconds = (h: string, m: string, s: string, ms: string) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000
  return text.replace(/\r/g, '').split(/\n\s*\n/).flatMap((block) => {
    const lines = block.split('\n')
    const at = lines.findIndex((line) => time.test(line))
    if (at < 0) return []
    const m = time.exec(lines[at])!
    const from = seconds(m[1], m[2], m[3], m[4])
    const to = seconds(m[5], m[6], m[7], m[8])
    const words = lines.slice(at + 1).join(' ').replace(/<[^>]*>/g, '').trim()
    return words && to > from ? [newClip(TEXT_TRACK, from, to - from, { text: words, y: 0.32, scale: 0.7, plate: true })] : []
  }).slice(0, 500)
}
