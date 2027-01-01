// Draws one moment of the project on a canvas and keeps its video and sound in step.
// The preview and the export both use this, so the exported video looks like the preview.
import { end, entrance, look, loudness, AUDIO_TRACK, STICKER_TRACK, TEXT_TRACK, VIDEO_TRACK } from './clips'
import type { Clip, MediaAsset } from '../types/editor.types'

export const sizes = [
  { label: '9:16', width: 1080, height: 1920 },
  { label: '1:1', width: 1080, height: 1080 },
  { label: '16:9', width: 1920, height: 1080 },
]

export const TEXT_FONTS: Record<string, string> = {
  Bold: '700 {size}px Inter, sans-serif',
  Classic: '600 {size}px Georgia, serif',
  Mono: '600 {size}px ui-monospace, monospace',
  Script: '600 {size}px cursive',
}
export const TEXT_COLORS = ['#ffffff', '#000000', '#ffd60a', '#ff453a', '#32d74b', '#0a84ff', '#bf5af2']

/** Where an item was drawn, so a finger can pick it up. */
export interface Box { id: string; x: number; y: number; width: number; height: number }

type Media = HTMLVideoElement | HTMLAudioElement | HTMLImageElement

export function createEngine(onFrame: () => void, connect?: (element: HTMLMediaElement) => (volume: number) => void) {
  const media = new Map<string, { element: Media; src: string; volume?: (v: number) => void }>()

  function get(asset: MediaAsset) {
    let item = media.get(asset.id)
    if (item && item.src === asset.url) return item
    const element = asset.kind === 'image' ? new Image() : document.createElement(asset.kind)
    if (element instanceof HTMLMediaElement) {
      element.preload = 'auto'
      element.setAttribute('playsinline', '')
      element.addEventListener('loadeddata', onFrame)
      element.addEventListener('seeked', onFrame)
    } else element.onload = onFrame
    element.src = asset.url
    item = { element, src: asset.url, volume: element instanceof HTMLMediaElement ? connect?.(element) : undefined }
    media.set(asset.id, item)
    return item
  }

  /** Starts, stops and seeks every video and sound to match the time. */
  function sync(clips: Clip[], assets: MediaAsset[], time: number, playing: boolean) {
    const busy = new Set<string>()
    const timed = clips.filter((c) => c.trackId === VIDEO_TRACK || c.trackId === AUDIO_TRACK)
    for (const clip of timed) {
      const asset = assets.find((a) => a.id === clip.assetId)
      if (!asset) continue
      const item = get(asset)
      const element = item.element
      if (!(element instanceof HTMLMediaElement) || time < clip.start || time >= end(clip)) continue
      busy.add(asset.id)
      const wanted = clip.offset + (time - clip.start) * clip.speed
      const volume = loudness(clip, time)
      if (item.volume) item.volume(volume)
      else element.volume = volume
      element.playbackRate = clip.speed
      if (!element.seeking && Math.abs(element.currentTime - wanted) > (playing ? 0.3 : 0.04)) element.currentTime = wanted
      if (playing && element.paused) void element.play().catch(() => {})
      if (!playing && !element.paused) element.pause()
    }
    for (const [id, item] of media) if (!busy.has(id) && item.element instanceof HTMLMediaElement && !item.element.paused) item.element.pause()
    // Get the next clip ready so it starts without a stutter.
    const next = timed.find((c) => c.start > time && c.start - time < 1 && !busy.has(c.assetId))
    const coming = next && media.get(next.assetId)?.element
    if (coming instanceof HTMLMediaElement && Math.abs(coming.currentTime - next!.offset) > 0.1 && !coming.seeking) coming.currentTime = next!.offset
  }

  function draw(context: CanvasRenderingContext2D, clips: Clip[], assets: MediaAsset[], time: number, moving = true): Box[] {
    const { width: W, height: H } = context.canvas
    context.fillStyle = '#000'
    context.fillRect(0, 0, W, H)
    const boxes: Box[] = []
    const on = clips.filter((c) => c.start <= time && time < end(c))

    const picture = (clip: Clip, come: ReturnType<typeof entrance>) => {
      const asset = assets.find((a) => a.id === clip.assetId)
      if (!asset) return false
      const element = get(asset).element
      const [w, h] = element instanceof HTMLVideoElement ? [element.videoWidth, element.videoHeight]
        : element instanceof HTMLImageElement ? [element.naturalWidth, element.naturalHeight] : [0, 0]
      if (!w || !h) return false
      const turned = clip.rotation % 180 !== 0
      const fit = (clip.fill ? Math.max : Math.min)(W / (turned ? h : w), H / (turned ? w : h)) * clip.scale
      context.save()
      context.globalAlpha = clip.opacity * come.alpha
      context.filter = look(clip)
      context.translate(W / 2 + (clip.x + come.shift) * W, H / 2 + clip.y * H)
      if (clip.flip) context.scale(-1, 1)
      context.rotate((clip.rotation * Math.PI) / 180)
      context.scale(come.grow, come.grow)
      context.drawImage(element as CanvasImageSource, (-w * fit) / 2, (-h * fit) / 2, w * fit, h * fit)
      context.restore()
      return true
    }

    for (const clip of on.filter((c) => c.trackId === VIDEO_TRACK)) {
      const come = entrance(clip, moving ? time : end(clip))
      // A cross-fade draws the last picture of the clip before underneath.
      if (clip.transitionIn?.type === 'dissolve' && come.alpha < 1) {
        const before = clips.find((c) => c.trackId === VIDEO_TRACK && c.id !== clip.id && Math.abs(end(c) - clip.start) < 0.05)
        if (before) picture(before, { alpha: 1, shift: 0, grow: 1 })
      }
      if (picture(clip, come)) boxes.push({ id: clip.id, x: 0, y: 0, width: W, height: H })
    }

    const short = Math.min(W, H)
    for (const clip of on.filter((c) => c.trackId === STICKER_TRACK || c.trackId === TEXT_TRACK).sort((a, b) => (a.trackId === TEXT_TRACK ? 1 : 0) - (b.trackId === TEXT_TRACK ? 1 : 0))) {
      if (!clip.text) continue
      const words = clip.trackId === TEXT_TRACK
      const size = short * (words ? 0.08 : 0.24) * clip.scale
      const come = entrance(clip, moving ? time : end(clip))
      context.save()
      context.globalAlpha = clip.opacity * come.alpha
      context.font = words ? (TEXT_FONTS[clip.font ?? 'Bold'] ?? TEXT_FONTS.Bold).replace('{size}', String(size)) : `${size}px 'Hopomo Emoji', 'Noto Color Emoji', sans-serif`
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillStyle = clip.color ?? '#ffffff'
      if (words) { context.shadowColor = clip.color === '#000000' ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.8)'; context.shadowBlur = size / 6 }
      // Break long text into lines that fit the frame.
      const lines: string[] = []
      for (const word of clip.text.split(' ')) {
        const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
        if (lines.length && context.measureText(joined).width <= W * 0.9) lines[lines.length - 1] = joined
        else lines.push(word)
      }
      const x = W / 2 + (clip.x + come.shift) * W
      const y = H / 2 + clip.y * H
      const height = lines.length * size * 1.25
      // Zoom grows around the middle of the words.
      context.translate(x, y)
      context.scale(come.grow, come.grow)
      context.translate(-x, -y)
      if (words && clip.plate) {
        const wide = Math.min(W * 0.96, Math.max(...lines.map((l) => context.measureText(l).width))) + size * 0.8
        context.fillStyle = clip.color === '#000000' ? '#ffffff' : '#000000'
        context.shadowBlur = 0
        context.fillRect(x - wide / 2, y - height / 2 - size * 0.15, wide, height + size * 0.3)
        context.fillStyle = clip.color ?? '#ffffff'
      }
      lines.forEach((line, i) => context.fillText(line, x, y - height / 2 + size * 0.625 + i * size * 1.25, W * 0.96))
      const width = Math.min(W, Math.max(...lines.map((l) => context.measureText(l).width)))
      context.restore()
      boxes.push({ id: clip.id, x: x - width / 2, y: y - height / 2, width, height })
    }
    return boxes
  }

  /** Waits until every file used on the timeline can be drawn. */
  async function load(clips: Clip[], assets: MediaAsset[]) {
    await Promise.all(assets.filter((a) => clips.some((c) => c.assetId === a.id)).map((asset) => {
      const element = get(asset).element
      const done = element instanceof HTMLImageElement ? element.complete : element.readyState >= 2
      return done ? null : new Promise<void>((resolve, reject) => {
        element.addEventListener(element instanceof HTMLImageElement ? 'load' : 'loadeddata', () => resolve(), { once: true })
        element.addEventListener('error', () => reject(new Error(`${asset.name} could not be opened.`)), { once: true })
      })
    }))
    await Promise.all([document.fonts.load("40px 'Hopomo Emoji'", String.fromCodePoint(0xf4e00)), document.fonts.load('700 40px Inter')]).catch(() => {})
  }

  function close() {
    for (const { element } of media.values()) if (element instanceof HTMLMediaElement) { element.pause(); element.removeAttribute('src'); element.load() }
    media.clear()
  }

  return { sync, draw, load, close }
}
