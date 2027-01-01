// Small pictures for the timeline: frames of each video and photo, and the shape of each sound.
import { useEffect, useState } from 'react'
import type { MediaAsset } from '../../types/editor.types'

export interface Strip {
  /** Seconds between two pictures; 0 when one picture stands for the whole file. Picture n shows second n × step. */
  step: number
  frames: string[]
  /** Loudness from 0 to 1, ten values a second. */
  waves?: number[]
}

const done = new Map<string, Strip>()
const wait = (target: EventTarget, type: string) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(type)), 5000)
  target.addEventListener(type, () => { clearTimeout(timer); resolve() }, { once: true })
})

function picture(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.height = 96
  canvas.width = Math.max(1, Math.round((96 * width) / height))
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.6)
}

// Some phones say a seek is finished before the new picture is there.
const painted = (video: HTMLVideoElement) => new Promise<void>((resolve) => {
  const timer = setTimeout(resolve, 120)
  video.requestVideoFrameCallback?.(() => { clearTimeout(timer); resolve() })
})

async function read(asset: MediaAsset, show: (strip: Strip) => void) {
  if (asset.kind === 'image') {
    const image = new Image()
    image.src = asset.url
    await image.decode()
    return show({ step: 0, frames: [picture(image, image.naturalWidth, image.naturalHeight)] })
  }
  if (asset.kind === 'audio') {
    const audio = new AudioContext()
    try {
      const sound = await audio.decodeAudioData(await (await fetch(asset.url)).arrayBuffer())
      const data = sound.getChannelData(0)
      const size = Math.max(1, Math.floor(sound.sampleRate / 10))
      const waves = Array.from({ length: Math.ceil(data.length / size) }, (_, i) => {
        let peak = 0
        for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j += 16) peak = Math.max(peak, Math.abs(data[j]))
        return peak
      })
      const top = waves.reduce((a, b) => Math.max(a, b), 0.01)
      return show({ step: 0, frames: [], waves: waves.map((w) => w / top) })
    } finally {
      void audio.close()
    }
  }
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = asset.url
  await wait(video, 'loadeddata')
  // Two a second, but never more than 240 for a long video.
  const length = asset.duration || 1
  const step = Math.max(0.5, length / 240)
  const frames: string[] = []
  for (let at = 0; at < length; at += step) {
    const seeked = wait(video, 'seeked')
    video.currentTime = Math.min(at + 0.01, Math.max(0, length - 0.05))
    await seeked
    await painted(video)
    frames.push(picture(video, video.videoWidth, video.videoHeight))
    show({ step, frames: [...frames] })
  }
  video.removeAttribute('src')
  video.load()
}

export function useFrames(assets: MediaAsset[]) {
  const [, setCount] = useState(0)
  useEffect(() => {
    for (const asset of assets) {
      if (done.has(asset.url)) continue
      done.set(asset.url, { step: 0, frames: [] })
      void read(asset, (strip) => { done.set(asset.url, strip); setCount((n) => n + 1) }).catch(() => {})
    }
  }, [assets])
  return (asset?: MediaAsset) => (asset ? done.get(asset.url) : undefined)
}
