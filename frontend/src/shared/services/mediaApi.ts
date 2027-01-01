// Uploading photos and videos. The server signs each upload; the file goes straight to storage.
export const MAX_PHOTO_MB = 10
export const MAX_VIDEO_MB = 100 // the most the storage service takes on its free plan
export const MAX_VIDEO_SECONDS = 600
export const MAX_FILE_MB = 10
export const FILE_TYPES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip'

// Redraws the photo at a sensible size. This also removes hidden details such as where it was taken.
export async function shrinkPhoto(file: File, max = 1600): Promise<Blob> {
  const failed = new Error('That photo could not be opened. Try a JPG or PNG.')
  const bitmap = await createImageBitmap(file).catch(() => { throw failed })
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff' // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw failed
  return blob
}

export function readVideo(file: File): Promise<{ duration: number; ratio?: number }> {
  const url = URL.createObjectURL(file)
  return new Promise<{ duration: number; ratio?: number }>((resolve, reject) => {
    const video = document.createElement('video')
    const failed = () => reject(new Error('That video could not be opened. Try an MP4.'))
    video.preload = 'metadata'
    video.onerror = failed
    const done = () => resolve({ duration: video.duration, ratio: video.videoHeight ? video.videoWidth / video.videoHeight : undefined })
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) return done()
      // A recording made in the browser only tells its length after jumping to its end.
      video.ondurationchange = () => { if (Number.isFinite(video.duration)) done() }
      video.currentTime = 1e7
    }
    video.src = url
  }).finally(() => URL.revokeObjectURL(url))
}

interface Ticket { url: string; fields: Record<string, string> }

export async function uploadMedia(file: Blob, kind: 'photo' | 'video' | 'voice' | 'file', onProgress: (percent: number) => void, signal: AbortSignal): Promise<string> {
  const res = await fetch('/api/media/upload-ticket', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind }),
    signal,
  })
  const data = (await res.json().catch(() => ({}))) as { ticket?: Ticket; message?: string }
  if (!res.ok || !data.ticket) throw new Error(data.message ?? 'Could not start the upload.')

  const form = new FormData()
  for (const [key, value] of Object.entries(data.ticket.fields)) form.append(key, value)
  form.append('file', file)
  const { url } = data.ticket

  // XMLHttpRequest, because fetch cannot report how much has been sent.
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    const cancel = () => request.abort()
    request.open('POST', url)
    request.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    request.onload = () => {
      let reply: { secure_url?: string; error?: { message?: string } } = {}
      try { reply = JSON.parse(request.responseText) } catch { /* handled below */ }
      if (request.status < 300 && reply.secure_url) resolve(reply.secure_url)
      else reject(new Error(reply.error?.message ? `Upload failed: ${reply.error.message}` : 'Upload failed. Please try again.'))
    }
    request.onerror = () => reject(new Error('Upload failed. Check your internet and try again.'))
    request.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'))
    request.onloadend = () => signal.removeEventListener('abort', cancel)
    signal.addEventListener('abort', cancel)
    if (signal.aborted) return reject(new DOMException('Upload cancelled', 'AbortError'))
    request.send(form)
  })
}
