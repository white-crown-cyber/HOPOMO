import type {
  Clip,
  EditorCommand,
  EditorProject,
  MediaAsset,
  Track,
} from '../types/editor.types'

let idCounter = 0
function nextId(): string {
  idCounter += 1
  return `cmd-${Date.now()}-${idCounter}`
}

/** A tiny command stack used by the editor store for undo/redo.
 *  Commands receive `get`/`set` from the store so they can read current
 *  state and write new state directly (Zustand `set` merges state). */
export function createCommandHistory() {
  let undoStack: EditorCommand[] = []
  let redoStack: EditorCommand[] = []

  return {
    push(command: EditorCommand) {
      undoStack.push(command)
      redoStack = []
    },
    undo() {
      const command = undoStack.pop()
      if (!command) return null
      redoStack.push(command)
      return command
    },
    redo() {
      const command = redoStack.pop()
      if (!command) return null
      undoStack.push(command)
      return command
    },
    canUndo() {
      return undoStack.length > 0
    },
    canRedo() {
      return redoStack.length > 0
    },
    clear() {
      undoStack = []
      redoStack = []
    },
  }
}

/** Built-in commands. Each captures previous state lazily inside
 *  `execute`/`undo` via `get`, so a command stays correct even if the
 *  store changed between being pushed and being replayed. */
export const editorCommands = {
  setProject: (project: EditorProject): EditorCommand => {
    let previous: EditorProject | null = null
    const command: EditorCommand = {
      id: nextId(),
      label: 'Set project',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        set({ project, dirty: true })
      },
      undo: (_get, set) => {
        set({ project: previous, dirty: true })
      },
    }
    return command
  },

  addTrack: (track: Track): EditorCommand => {
    let previous: EditorProject | null = null
    const command: EditorCommand = {
      id: nextId(),
      label: 'Add track',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        if (!previous) return
        const next = {
          ...previous,
          tracks: [...previous.tracks, track],
          updatedAt: Date.now(),
        }
        set({ project: next, dirty: true })
      },
      undo: (_get, set) => {
        if (!previous) return
        set({ project: previous, dirty: true })
      },
    }
    return command
  },

  removeTrack: (trackId: string): EditorCommand => {
    let previous: EditorProject | null = null
    let removed: Track | null = null
    let removedIndex = -1
    const command: EditorCommand = {
      id: nextId(),
      label: 'Remove track',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        if (!previous) return
        removedIndex = previous.tracks.findIndex((t) => t.id === trackId)
        removed = removedIndex >= 0 ? previous.tracks[removedIndex] : null
        const next = {
          ...previous,
          tracks: previous.tracks.filter((t) => t.id !== trackId),
          clips: previous.clips.filter((c) => c.trackId !== trackId),
          updatedAt: Date.now(),
        }
        set({ project: next, dirty: true })
      },
      undo: (_get, set) => {
        if (!previous || !removed) return
        set({
          project: {
            ...previous,
            tracks: [
              ...previous.tracks.slice(0, removedIndex),
              removed,
              ...previous.tracks.slice(removedIndex),
            ],
            clips: previous.clips,
            updatedAt: Date.now(),
          },
          dirty: true,
        })
      },
    }
    return command
  },

  addClip: (clip: Clip): EditorCommand => {
    let previous: EditorProject | null = null
    let previousSelected: string | null = null
    const command: EditorCommand = {
      id: nextId(),
      label: 'Add clip',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        previousSelected = (_get as any).selectedClipId ?? null
        if (!previous) return
        const next = {
          ...previous,
          clips: [...previous.clips, clip],
          updatedAt: Date.now(),
        }
        set({ project: next, selectedClipId: clip.id, dirty: true })
      },
      undo: (_get, set) => {
        if (!previous) return
        set({ project: previous, selectedClipId: previousSelected, dirty: true })
      },
    }
    return command
  },

  removeClip: (clipId: string): EditorCommand => {
    let previous: EditorProject | null = null
    let removed: Clip | null = null
    let removedIndex = -1
    let previousSelected: string | null = null
    const command: EditorCommand = {
      id: nextId(),
      label: 'Remove clip',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        previousSelected = (_get as any).selectedClipId ?? null
        if (!previous) return
        removedIndex = previous.clips.findIndex((c) => c.id === clipId)
        removed = removedIndex >= 0 ? previous.clips[removedIndex] : null
        const next = {
          ...previous,
          clips: previous.clips.filter((c) => c.id !== clipId),
          updatedAt: Date.now(),
        }
        set({
          project: next,
          selectedClipId: previousSelected === clipId ? null : previousSelected,
          dirty: true,
        })
      },
      undo: (_get, set) => {
        if (!previous || !removed) return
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
          selectedClipId: removed.id,
          dirty: true,
        })
      },
    }
    return command
  },

  moveClip: (
    clipId: string,
    patch: { trackId?: string; start?: number }
  ): EditorCommand => {
    let previous: EditorProject | null = null
    let previousTrackId = ''
    let previousStart = 0
    const command: EditorCommand = {
      id: nextId(),
      label: 'Move clip',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        if (!previous) return
        const clip = previous.clips.find((c) => c.id === clipId)
        if (!clip) return
        previousTrackId = clip.trackId
        previousStart = clip.start
        const next = {
          ...previous,
          clips: previous.clips.map((c) =>
            c.id === clipId ? { ...c, ...patch } : c
          ),
          updatedAt: Date.now(),
        }
        set({ project: next, dirty: true })
      },
      undo: (_get, set) => {
        if (!previous) return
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
        })
      },
    }
    return command
  },

  setClipProperty: (clipId: string, property: Partial<Clip>): EditorCommand => {
    let previous: EditorProject | null = null
    let previousProperty: Clip | null = null
    const command: EditorCommand = {
      id: nextId(),
      label: 'Edit clip',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        if (!previous) return
        const clip = previous.clips.find((c) => c.id === clipId)
        if (!clip) return
        previousProperty = { ...clip }
        const next = {
          ...previous,
          clips: previous.clips.map((c) =>
            c.id === clipId ? { ...c, ...property } : c
          ),
          updatedAt: Date.now(),
        }
        set({ project: next, dirty: true })
      },
      undo: (_get, set) => {
        if (!previous || !previousProperty) return
        set({
          project: {
            ...previous,
            clips: previous.clips.map((c) =>
              c.id === clipId ? previousProperty : c
            ) as Clip[],
            updatedAt: Date.now(),
          },
          dirty: true,
        })
      },
    }
    return command
  },

  addAssets: (assets: MediaAsset[]): EditorCommand => {
    let previous: EditorProject | null = null
    const command: EditorCommand = {
      id: nextId(),
      label: 'Import media',
      execute: (_get, set) => {
        previous = (_get as any).project ?? null
        const next = previous
          ? { ...previous, assets: [...previous.assets, ...assets], updatedAt: Date.now() }
          : undefined
        set({ project: next, dirty: true })
      },
      undo: (_get, set) => {
        set({ project: previous, dirty: true })
      },
    }
    return command
  },
}
