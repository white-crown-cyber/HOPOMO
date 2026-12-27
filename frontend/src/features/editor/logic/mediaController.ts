import type { MediaAsset, MediaKind } from '../types/editor.types'
import { useEditorStore } from '../store/editorStore'
import {
  probeMedia,
  probeImage,
  videoThumbnail,
  imageThumbnail,
  audioThumbnail,
} from './mediaProbe'

function getMediaKind(file: File): MediaKind | null {
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('audio/')) return 'audio'
  return null
}

async function buildAsset(file: File): Promise<MediaAsset | null> {
  const kind = getMediaKind(file)
  if (!kind) return null
  const url = URL.createObjectURL(file)
  let duration = 0
  let width = 0
  let height = 0
  let thumbnail: string | undefined = undefined

  try {
    if (kind === 'video') {
      const meta = await probeMedia(url, 'video')
      duration = meta.duration
      width = meta.width
      height = meta.height
      thumbnail = (await videoThumbnail(url, Math.min(1, duration / 2))) ?? undefined
    } else if (kind === 'image') {
      const meta = await probeImage(url)
      width = meta.width
      height = meta.height
      thumbnail = (await imageThumbnail(url)) ?? undefined
    } else {
      // audio
      const meta = await probeMedia(url, 'audio')
      duration = meta.duration
      thumbnail = audioThumbnail()
    }
  } catch (error) {
    // Probing is best-effort; asset still gets imported with defaults.
    console.warn('[editor] probe failed for', file.name, error)
  }

  return {
    id: crypto.randomUUID(),
    name: file.name,
    kind,
    file,
    url,
    duration,
    width,
    height,
    thumbnail,
  }
}

export async function importMediaFiles(files: File[]): Promise<void> {
  const assets: MediaAsset[] = []
  for (const file of files) {
    const asset = await buildAsset(file)
    if (asset) assets.push(asset)
  }
  if (assets.length) useEditorStore.getState().addAssets(assets)
}

export async function importMediaFile(file: File): Promise<MediaAsset | null> {
  return buildAsset(file)
}
