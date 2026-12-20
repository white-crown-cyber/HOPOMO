export type MediaKind = 'video' | 'image' | 'audio'

export interface MediaAsset {
  id: string
  name: string
  kind: MediaKind
  file: File
  url: string
}

export interface EditorProject {
  id: string
  name: string
  width: number
  height: number
  fps: number
  assets: MediaAsset[]
  createdAt: number
  updatedAt: number
}
