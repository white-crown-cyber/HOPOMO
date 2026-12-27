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
}

export const end = (c: Clip) => c.start + c.duration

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
  const second: Clip = { ...clip, id: crypto.randomUUID(), start: time, offset: clip.offset + first * clip.speed, duration: clip.duration - first }
  return clips.flatMap((c) => (c.id === id ? [{ ...c, duration: first }, second] : [c]))
}
