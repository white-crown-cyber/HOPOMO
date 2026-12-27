// A finished Studio video on its way to the post screen.
import { create } from 'zustand'

export const usePendingVideo = create<{ video?: { file: Blob; duration: number; ratio: number } }>(() => ({}))
