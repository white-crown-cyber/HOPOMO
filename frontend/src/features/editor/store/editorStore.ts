import { create } from 'zustand'
import type {
  EditorProject,
  EditorState,
  PlaybackState,
} from '../types/editor.types'
import { saveDraft, loadDraft, deleteDraft } from './drafts'
import { createCommandHistory } from '../logic/commandHistory'

const DRAFT_PROJECT_ID = 'default'
const AUTOSAVE_DELAY_MS = 500

function emptyProject(overrides: Partial<EditorProject> = {}): EditorProject {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    name: 'Untitled project',
    width: 1080,
    height: 1920,
    fps: 30,
    aspectRatio: '9:16',
    duration: 0,
    backgroundColor: '#000000',
    tracks: [],
    clips: [],
    assets: [],
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
    ...overrides,
  }
}

const initialPlayback: PlaybackState = {
  currentTime: 0,
  isPlaying: false,
  duration: 0,
}

export const useEditorStore = create<EditorState>()(
    (set, get) => {
      const history = createCommandHistory()

      return {
        project: null,
        playback: initialPlayback,
        selectedClipId: null,
        canUndo: false,
        canRedo: false,
        dirty: false,

        setProject: (project) => {
          const previous = get().project
          set({ project, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Set project',
            execute: () => set({ project, dirty: true }),
            undo: () => set({ project: previous ?? null, dirty: true }),
          })
          historyCanUndoRedo(set, history)
        },

        updateProject: (patch) => {
          const previous = get().project
          if (!previous) return
          const next: EditorProject = { ...previous, ...patch, updatedAt: Date.now() }
          set({ project: next, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Update project',
            execute: () => set({ project: next, dirty: true }),
            undo: () => set({ project: previous, dirty: true }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        addTrack: (track) => {
          const previous = get().project
          if (!previous) return
          const next = {
            ...previous,
            tracks: [...previous.tracks, track],
            updatedAt: Date.now(),
          }
          set({ project: next, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Add track',
            execute: () => set({ project: next, dirty: true }),
            undo: () =>
              set({
                project: {
                  ...next,
                  tracks: next.tracks.filter((t) => t.id !== track.id),
                  updatedAt: Date.now(),
                },
                dirty: true,
              }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        removeTrack: (trackId) => {
          const previous = get().project
          if (!previous) return
          const removedIndex = previous.tracks.findIndex((t) => t.id === trackId)
          const removed = removedIndex >= 0 ? previous.tracks[removedIndex] : null
          const next = {
            ...previous,
            tracks: previous.tracks.filter((t) => t.id !== trackId),
            clips: previous.clips.filter((c) => c.trackId !== trackId),
            updatedAt: Date.now(),
          }
          set({ project: next, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Remove track',
            execute: () => set({ project: next, dirty: true }),
            undo: () => {
              if (!removed) return
              set({
                project: {
                  ...previous,
                  tracks: [...previous.tracks.slice(0, removedIndex), removed, ...previous.tracks.slice(removedIndex)],
                  clips: previous.clips,
                  updatedAt: Date.now(),
                },
                dirty: true,
              })
            },
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        addClip: (clip) => {
          const previous = get().project
          if (!previous) return
          const next = {
            ...previous,
            clips: [...previous.clips, clip],
            updatedAt: Date.now(),
          }
          set({ project: next, selectedClipId: clip.id, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Add clip',
            execute: () => set({ project: next, selectedClipId: clip.id, dirty: true }),
            undo: () =>
              set({
                project: { ...previous, updatedAt: Date.now() },
                selectedClipId: null,
                dirty: true,
              }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        removeClip: (clipId) => {
          const previous = get().project
          if (!previous) return
          const removedIndex = previous.clips.findIndex((c) => c.id === clipId)
          const removed = removedIndex >= 0 ? previous.clips[removedIndex] : null
          const next = {
            ...previous,
            clips: previous.clips.filter((c) => c.id !== clipId),
            updatedAt: Date.now(),
          }
          set({
            project: next,
            selectedClipId: get().selectedClipId === clipId ? null : get().selectedClipId,
            dirty: true,
          })
          history.push({
            id: crypto.randomUUID(),
            label: 'Remove clip',
            execute: () =>
              set({
                project: next,
                selectedClipId: null,
                dirty: true,
              }),
            undo: () => {
              if (!removed) return
              set({
                project: {
                  ...previous,
                  clips: [
                    ...previous.clips.slice(0, removedIndex),
                    removed,
                    ...previous.clips.slice(removedIndex),
                  ],
                  updatedAt: Date.now(),
                },
                selectedClipId: clipId,
                dirty: true,
              })
            },
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        moveClip: (clipId, patch) => {
          const previous = get().project
          if (!previous) return
          const clip = previous.clips.find((c) => c.id === clipId)
          if (!clip) return
          const previousTrackId = clip.trackId
          const previousStart = clip.start
          const next = {
            ...previous,
            clips: previous.clips.map((c) =>
              c.id === clipId ? { ...c, ...patch, updatedAt: Date.now() } : c
            ),
            updatedAt: Date.now(),
          }
          set({ project: next, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Move clip',
            execute: () => set({ project: next, dirty: true }),
            undo: () =>
              set({
                project: {
                  ...previous,
                  clips: previous.clips.map((c) =>
                    c.id === clipId
                      ? { ...c, trackId: previousTrackId, start: previousStart }
                      : c
                  ),
                  updatedAt: Date.now(),
                },
                dirty: true,
              }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        setClipProperty: (clipId, property) => {
          const previous = get().project
          if (!previous) return
          const clip = previous.clips.find((c) => c.id === clipId)
          if (!clip) return
          const previousProperty = { ...clip }
          const next = {
            ...previous,
            clips: previous.clips.map((c) =>
              c.id === clipId ? { ...c, ...property } : c
            ),
            updatedAt: Date.now(),
          }
          set({ project: next, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Edit clip',
            execute: () => set({ project: next, dirty: true }),
            undo: () =>
              set({
                project: {
                  ...previous,
                  clips: previous.clips.map((c) =>
                    c.id === clipId ? previousProperty : c
                  ),
                  updatedAt: Date.now(),
                },
                dirty: true,
              }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        commit: (clips, assets) => {
          const previous = get().project
          if (!previous) return
          const duration = Math.max(0, ...clips.map((c) => c.start + c.duration))
          const next = { ...previous, clips, assets: assets ?? previous.assets, duration, updatedAt: Date.now() }
          set({ project: next, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Edit timeline',
            execute: () => set({ project: next, dirty: true }),
            undo: () => set({ project: previous, dirty: true }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        addAssets: (assets) => {
          const previous = get().project
          const next = previous
            ? {
                ...previous,
                assets: [...previous.assets, ...assets],
                updatedAt: Date.now(),
              }
            : emptyProject({ assets })
          set({ project: next, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Import media',
            execute: () => set({ project: next, dirty: true }),
            undo: () =>
              set({
                project: previous ?? null,
                dirty: true,
              }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        clearAssets: () => {
          const previous = get().project
          if (!previous) return
          set({ project: { ...previous, assets: [], updatedAt: Date.now() }, dirty: true })
          history.push({
            id: crypto.randomUUID(),
            label: 'Clear media',
            execute: () =>
              set({
                project: { ...previous, assets: [], updatedAt: Date.now() },
                dirty: true,
              }),
            undo: () => set({ project: previous, dirty: true }),
          })
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        setPlayback: (patch) => {
          set({ playback: { ...get().playback, ...patch } })
        },

        selectClip: (clipId) => {
          set({ selectedClipId: clipId })
        },

        pushCommand: (command) => {
          history.push(command)
          historyCanUndoRedo(set, history)
        },

        undo: () => {
          const command = history.undo()
          if (!command) return
          command.undo(get, set)
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        redo: () => {
          const command = history.redo()
          if (!command) return
          command.execute(get, set)
          historyCanUndoRedo(set, history)
          scheduleAutosave()
        },

        markClean: () => set({ dirty: false }),

        markDirty: () => set({ dirty: true }),
      }
    }
)

let autosaveTimer: ReturnType<typeof setTimeout> | null = null

function scheduleAutosave() {
  if (autosaveTimer) clearTimeout(autosaveTimer)
  autosaveTimer = setTimeout(async () => {
    const state = useEditorStore.getState()
    if (!state.project || !state.dirty) return
    try {
      await saveDraft(DRAFT_PROJECT_ID, state.project)
      state.markClean()
    } catch (error) {
      // IndexedDB may be unavailable in private mode; degrade gracefully.
      console.warn('[editor] autosave failed', error)
    }
  }, AUTOSAVE_DELAY_MS)
}

function historyCanUndoRedo(
  set: (partial: Partial<EditorState>) => void,
  history: ReturnType<typeof createCommandHistory>
) {
  set({ canUndo: history.canUndo(), canRedo: history.canRedo() })
}

// Load the saved draft on first use so an in-progress edit survives reloads.
// It is not an edit, so it does not go into the undo history.
export async function hydrateDraft(): Promise<void> {
  try {
    const record = await loadDraft(DRAFT_PROJECT_ID) as { project?: any } | null
    // Older drafts were wrapped twice by mistake.
    const saved = record?.project?.project ?? record?.project
    if (!saved?.tracks || !saved.clips || !saved.assets || useEditorStore.getState().project) return
    // Links made with createObjectURL die on reload, so make them again from the saved files.
    const assets = saved.assets.map((asset: any) => (asset.file instanceof Blob ? { ...asset, url: URL.createObjectURL(asset.file) } : asset))
    useEditorStore.setState({ project: { ...saved, assets }, dirty: false })
  } catch (error) {
    console.warn('[editor] draft hydration failed', error)
  }
}

// Discard the persisted draft (e.g. after a successful export/publish).
export async function clearDraft(): Promise<void> {
  try {
    await deleteDraft(DRAFT_PROJECT_ID)
  } catch (error) {
    console.warn('[editor] draft clear failed', error)
  }
}
