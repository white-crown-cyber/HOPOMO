import type { EditorProject } from '../types/editor.types'

export interface ExportProgress {
  stage: 'preparing' | 'recording' | 'encoding' | 'done' | 'error'
  progress: number // 0..1
  message?: string
}

export async function exportProject(
  project: EditorProject,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal,
): Promise<Blob | null> {
  onProgress({ stage: 'preparing', progress: 0, message: 'Preparing canvas…' })

  const canvas = document.createElement('canvas')
  canvas.width = project.width
  canvas.height = project.height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    onProgress({ stage: 'error', progress: 0, message: 'Canvas unavailable' })
    return null
  }

  // Collect clips sorted by start time
  const clips = [...project.clips].sort((a, b) => a.start - b.start)
  const totalDuration = Math.max(
    project.duration,
    ...clips.map((c) => c.start + c.duration),
    1,
  )

  // Build a map of assetId -> object url
  const assetUrl = new Map(project.assets.map((a) => [a.id, a.url]))

  // Determine supported mime type
  const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm'

  const stream = canvas.captureStream(project.fps)
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 })
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }

  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
    recorder.onerror = (e) => reject(e)
  })

  recorder.start(100)

  const fps = project.fps
  const frameInterval = 1000 / fps
  const totalFrames = Math.ceil(totalDuration * fps)
  let frame = 0

  onProgress({ stage: 'recording', progress: 0, message: 'Rendering frames…' })

  while (frame < totalFrames) {
    if (signal?.aborted) {
      recorder.stop()
      onProgress({ stage: 'error', progress: frame / totalFrames, message: 'Cancelled' })
      return null
    }
    const t = frame / fps
    // draw background
    ctx.fillStyle = project.backgroundColor || '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // draw active clips
    for (const clip of clips) {
      if (t < clip.start || t >= clip.start + clip.duration) continue
      const assetUrlStr = assetUrl.get(clip.assetId)
      if (!assetUrlStr) continue
      // Draw a placeholder rectangle (real frame extraction would require VideoFrame decoding)
      ctx.save()
      ctx.globalAlpha = clip.opacity
      ctx.fillStyle = 'rgba(124,58,237,0.6)'
      const w = canvas.width * clip.scale
      const h = canvas.height * clip.scale
      ctx.fillRect(
        (canvas.width - w) / 2 + clip.x,
        (canvas.height - h) / 2 + clip.y,
        w,
        h,
      )
      ctx.restore()
    }

    await new Promise((r) => setTimeout(r, frameInterval))
    frame++
    onProgress({ stage: 'recording', progress: frame / totalFrames, message: `Frame ${frame}/${totalFrames}` })
  }

  recorder.stop()
  const blob = await finished
  onProgress({ stage: 'done', progress: 1, message: 'Export complete' })
  return blob
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}