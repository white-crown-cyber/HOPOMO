// Small, pure rules for the timeline.
import type { Clip, EditorProject, MediaAsset } from '../types/editor.types'

export const VIDEO_TRACK = 'track-video-1'
export const AUDIO_TRACK = 'track-audio-1'
export const TEXT_TRACK = 'track-text-1'
export const STICKER_TRACK = 'track-overlay-1'
export const SHORTEST = 0.3
export const PICTURE_SECONDS = 4

export const FILTERS: Record<string, string> = {
  none: 'none', grayscale: 'grayscale(1)', sepia: 'sepia(1)', invert: 'invert(1)',
  warm: 'sepia(0.35) saturate(1.3)', cool: 'hue-rotate(15deg) saturate(1.1)', vivid: 'saturate(1.6) contrast(1.1)',
  noir: 'grayscale(1) contrast(1.4) brightness(0.95)', bright: 'brightness(1.18) saturate(1.1)', soft: 'contrast(0.9) brightness(1.08) saturate(0.85)',
  retro: 'sepia(0.5) contrast(1.15) saturate(0.9)',
}

export const end = (c: Clip) => c.start + c.duration

/** The chosen filter followed by the three sliders, as one canvas filter. */
export function look(clip: Clip) {
  const parts = [FILTERS[clip.filter] ?? 'none']
  for (const [name, value] of [['brightness', clip.brightness], ['contrast', clip.contrast], ['saturate', clip.saturation]] as const)
    if (value !== undefined && value !== 1) parts.push(`${name}(${value})`)
  return parts.filter((p) => p !== 'none').join(' ') || 'none'
}

/** How loud a clip is at a moment, with its fades. */
export function loudness(clip: Clip, time: number) {
  const volume = clip.volume ?? 1
  if (!clip.soften) return volume
  const ramp = Math.min(1, clip.duration / 2)
  return volume * Math.max(0, Math.min(1, (time - clip.start) / ramp, (end(clip) - time) / ramp))
}

/** A second copy right after the clip. */
export function duplicate(clips: Clip[], id: string): { clips: Clip[]; id: string } | null {
  const clip = clips.find((c) => c.id === id)
  if (!clip) return null
  // On the picture track the small step only decides the order; packing closes the gaps.
  const copy: Clip = { ...clip, id: crypto.randomUUID(), start: clip.trackId === VIDEO_TRACK ? clip.start + 0.001 : end(clip), transitionIn: { type: 'none', duration: 0 } }
  return { clips: pack([...clips, copy]), id: copy.id }
}

/** How a clip comes in. Pictures come from black; text and stickers over the picture. */
export const ENTRANCES = [
  ['none', 'None'], ['fade', 'Fade'], ['slide-left', 'From right'], ['slide-right', 'From left'], ['zoom', 'Zoom'], ['dissolve', 'Cross-fade'], ['type', 'Typing'],
] as const
export const ENTRANCE_SECONDS = 0.5

/** Where a clip is during its entrance: how visible, how far to the side (part of the width) and how big. */
export function entrance(clip: Clip, time: number) {
  const { type = 'none', duration = 0 } = clip.transitionIn ?? {}
  const length = Math.min(duration, clip.duration)
  const passed = length > 0 ? Math.min(1, Math.max(0, (time - clip.start) / length)) : 1
  if (type === 'none' || type === 'type' || passed === 1) return { alpha: 1, shift: 0, grow: 1 }
  const left = (1 - passed) ** 3
  return {
    alpha: 1 - left,
    shift: type === 'slide-left' ? left * 0.6 : type === 'slide-right' ? -left * 0.6 : 0,
    grow: type === 'zoom' ? 1 + left * 0.35 : 1,
  }
}

/** Clips on the video track follow each other with no gaps. */
export function pack(clips: Clip[]): Clip[] {
  let at = 0
  const placed = new Map(
    clips.filter((c) => c.trackId === VIDEO_TRACK).sort((a, b) => a.start - b.start)
      .map((c) => { const next = { ...c, start: at }; at += c.duration; return [c.id, next] as const }),
  )
  return clips.map((c) => placed.get(c.id) ?? c)
}

export function newClip(trackId: string, start: number, duration: number, patch: Partial<Clip> = {}): Clip {
  return {
    id: crypto.randomUUID(), assetId: '', trackId, start, offset: 0, duration,
    x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, speed: 1, filter: 'none',
    effects: [], keyframes: [], transitionIn: { type: 'none', duration: 0 }, transitionOut: { type: 'none', duration: 0 },
    ...patch,
  }
}

/** Puts imported files at the end of their track, one after another. */
export function appendMedia(project: EditorProject, assets: MediaAsset[]): Clip[] {
  const clips = [...project.clips]
  for (const asset of assets) {
    const track = asset.kind === 'audio' ? AUDIO_TRACK : VIDEO_TRACK
    const start = Math.max(0, ...clips.filter((c) => c.trackId === track).map(end))
    const length = asset.kind === 'image' ? PICTURE_SECONDS : asset.duration || PICTURE_SECONDS
    clips.push(newClip(track, start, length, { assetId: asset.id }))
  }
  return clips
}

/** The longest a clip can be: video and sound cannot run past the end of their file. */
export function longest(clip: Clip, asset?: MediaAsset) {
  if (!asset || asset.kind === 'image' || !asset.duration) return 600
  return (asset.duration - clip.offset) / clip.speed
}

export function splitAt(clips: Clip[], id: string, time: number): Clip[] | null {
  const clip = clips.find((c) => c.id === id)
  if (!clip || time < clip.start + SHORTEST || time > end(clip) - SHORTEST) return null
  const first = time - clip.start
  const second: Clip = { ...clip, id: crypto.randomUUID(), start: time, offset: clip.offset + first * clip.speed, duration: clip.duration - first, transitionIn: { type: 'none', duration: 0 } }
  return clips.flatMap((c) => (c.id === id ? [{ ...c, duration: first }, second] : [c]))
}
