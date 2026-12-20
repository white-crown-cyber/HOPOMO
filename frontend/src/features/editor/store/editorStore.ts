import { create } from 'zustand'
import type { MediaAsset } from '../types/editor.types'

interface EditorState {
  assets: MediaAsset[]
  addAssets: (assets: MediaAsset[]) => void
  clearAssets: () => void
}

export const useEditorStore = create<EditorState>((set) => ({
  assets: [],
  addAssets: (newAssets) => set((state) => ({ assets: [...state.assets, ...newAssets] })),
  clearAssets: () => set({ assets: [] }),
}))
