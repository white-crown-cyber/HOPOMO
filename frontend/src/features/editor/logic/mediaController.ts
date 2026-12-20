import type { MediaAsset, MediaKind } from '../types/editor.types'
import { useEditorStore } from '../store/editorStore'

function getMediaKind(file: File): MediaKind | null {
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('audio/')) return 'audio'
  return null
}

export async function importMediaFiles(files: File[]): Promise<void> {
  const assets: MediaAsset[] = files.flatMap((file) => {
    const kind = getMediaKind(file)
    if (!kind) return []
    return [{
      id: crypto.randomUUID(),
      name: file.name,
      kind,
      file,
      url: URL.createObjectURL(file),
    }]
  })
  useEditorStore.getState().addAssets(assets)
}
