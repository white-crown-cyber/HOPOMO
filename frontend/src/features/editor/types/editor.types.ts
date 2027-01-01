export type MediaKind = 'video' | 'image' | 'audio'

export interface MediaAsset {
  id: string
  name: string
  kind: MediaKind
  /** Original file (kept in memory while the session lasts). */
  file: File | null
  /** Object URL for preview / playback. */
  url: string
  duration: number // seconds
  width: number
  height: number
  thumbnail?: string
}

export type TrackKind = 'video' | 'audio' | 'text' | 'overlay'

export interface Track {
  id: string
  name: string
  kind: TrackKind
  locked: boolean
  visible: boolean
}

export interface ClipEffect {
  id: string
  type: string
  params: Record<string, unknown>
  enabled: boolean
}

export interface ClipKeyframe {
  id: string
  /** Time relative to clip start (seconds). */
  time: number
  property: 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'speed'
  value: number
  easing: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out'
}

export interface ClipTransition {
  type: 'fade' | 'slide-left' | 'slide-right' | 'zoom' | 'dissolve' | 'type' | 'none'
  duration: number
}

export interface Clip {
  id: string
  assetId: string
  trackId: string
  /** Start time of the clip within the project timeline (seconds). */
  start: number
  /** Start time within the source media (seconds). */
  offset: number
  /** Duration of the clip as it appears on the timeline (seconds). */
  duration: number
  x: number
  y: number
  scale: number
  rotation: number
  opacity: number
  /** Words of a text clip, or the emoji of a sticker clip. */
  text?: string
  volume?: number // 0 to 1, for video and sound
  fill?: boolean // picture covers the whole frame, cutting off the edges
  flip?: boolean // mirrored left to right
  brightness?: number // 1 is unchanged
  contrast?: number
  saturation?: number
  soften?: boolean // sound fades in at the start and out at the end
  plate?: boolean // a box behind the words
  stroke?: boolean // an outline around the words
  shadow?: boolean // on unless switched off
  align?: 'left' | 'center' | 'right'
  effect?: 'shake' | 'glitch'
  blur?: number // 0 to 1
  warmth?: number // -1 cold to 1 warm
  color?: string // text colour
  font?: string // text style name
  /** Playback speed multiplier (1 = normal). */
  speed: number
  /** CSS filter preset name. */
  filter: string
  effects: ClipEffect[]
  keyframes: ClipKeyframe[]
  transitionIn: ClipTransition
  transitionOut: ClipTransition
}

export interface EditorProject {
  id: string
  name: string
  width: number
  height: number
  fps: number
  aspectRatio: string
  duration: number // seconds, computed from timeline
  backgroundColor: string
  tracks: Track[]
  clips: Clip[]
  assets: MediaAsset[]
  createdAt: number
  updatedAt: number
  schemaVersion: number
}

export interface PlaybackState {
  currentTime: number
  isPlaying: boolean
  duration: number
}

export type EditorAction =
  | { type: 'editor/SET_PROJECT'; payload: EditorProject }
  | { type: 'editor/UPDATE_PROJECT'; payload: Partial<EditorProject> }
  | { type: 'editor/ADD_TRACK'; payload: Track }
  | { type: 'editor/REMOVE_TRACK'; payload: { trackId: string } }
  | { type: 'editor/ADD_CLIP'; payload: Clip }
  | { type: 'editor/REMOVE_CLIP'; payload: { clipId: string } }
  | { type: 'editor/MOVE_CLIP'; payload: { clipId: string; trackId?: string; start?: number } }
  | { type: 'editor/SET_CLIP_PROPERTY'; payload: { clipId: string; property: Partial<Clip> } }
  | { type: 'editor/ADD_ASSETS'; payload: MediaAsset[] }
  | { type: 'editor/CLEAR_ASSETS' }
  | { type: 'editor/SET_PLAYBACK'; payload: Partial<PlaybackState> }
  | { type: 'editor/SELECT_CLIP'; payload: { clipId: string | null } }

export interface EditorState {
  project: EditorProject | null
  playback: PlaybackState
  selectedClipId: string | null
  canUndo: boolean
  canRedo: boolean
  dirty: boolean
  setProject: (project: EditorProject) => void
  updateProject: (patch: Partial<EditorProject>) => void
  addTrack: (track: Track) => void
  removeTrack: (trackId: string) => void
  addClip: (clip: Clip) => void
  removeClip: (clipId: string) => void
  moveClip: (clipId: string, patch: { trackId?: string; start?: number }) => void
  setClipProperty: (clipId: string, property: Partial<Clip>) => void
  addAssets: (assets: MediaAsset[]) => void
  /** One edit of the timeline, as one undo step. */
  commit: (clips: Clip[], assets?: MediaAsset[]) => void
  clearAssets: () => void
  setPlayback: (patch: Partial<PlaybackState>) => void
  selectClip: (clipId: string | null) => void
  undo: () => void
  redo: () => void
  markClean: () => void
  markDirty: () => void
  // History command stack
  pushCommand: (command: EditorCommand) => void
}

export interface EditorCommand {
  id: string
  label: string
  execute: (get: () => EditorState, set: (partial: Partial<EditorState>) => void) => void
  undo: (get: () => EditorState, set: (partial: Partial<EditorState>) => void) => void
  toJSON?: () => unknown
}

export const DEFAULT_PROJECT: Partial<EditorProject> = {
  width: 1080,
  height: 1920,
  fps: 30,
  aspectRatio: '9:16',
  duration: 0,
  backgroundColor: '#000000',
  tracks: [],
  clips: [],
  assets: [],
  schemaVersion: 1,
}
