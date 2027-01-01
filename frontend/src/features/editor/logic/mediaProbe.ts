/** Media probing: duration, dimensions, and thumbnails.
 *
 * Uses HTML media elements (video/audio) and Image to read metadata from
 * object URLs without uploading anything. Thumbnails are rendered to canvas
 * via Canvas 2D so they work in every modern browser.
 */

export interface MediaMeta {
  duration: number // seconds
  width: number
  height: number
}

let videoProbe: HTMLVideoElement | null = null
let audioProbe: HTMLAudioElement | null = null
let imageProbe: HTMLImageElement | null = null

function getVideoProbe(): HTMLVideoElement {
  if (!videoProbe) {
    videoProbe = document.createElement('video')
    videoProbe.preload = 'metadata'
    videoProbe.style.display = 'none'
    document.body.appendChild(videoProbe)
  }
  return videoProbe
}

function getAudioProbe(): HTMLAudioElement {
  if (!audioProbe) {
    audioProbe = document.createElement('audio')
    audioProbe.preload = 'metadata'
    audioProbe.style.display = 'none'
    document.body.appendChild(audioProbe)
  }
  return audioProbe
}

function getImageProbe(): HTMLImageElement {
  if (!imageProbe) {
    imageProbe = new Image()
    imageProbe.style.display = 'none'
    document.body.appendChild(imageProbe)
  }
  return imageProbe
}

function waitForEvent<T extends Event>(
  target: EventTarget,
  type: string,
  timeoutMs: number = 15000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      target.removeEventListener(type, handler)
      reject(new Error(`timeout waiting for ${type}`))
    }, timeoutMs)
    const handler = (event: Event) => {
      clearTimeout(timer)
      target.removeEventListener(type, handler)
      resolve(event as T)
    }
    target.addEventListener(type, handler, { once: true })
  })
}

/** Read duration + dimensions from a video or audio file URL. */
export async function probeMedia(url: string, kind: 'video' | 'audio'): Promise<MediaMeta> {
  const probe = kind === 'video' ? getVideoProbe() : getAudioProbe()
  probe.src = url
  await waitForEvent(probe, 'loadedmetadata')
  // Recordings made in the browser say their length is endless until you jump to the end.
  if (probe.duration === Infinity) {
    const measured = waitForEvent(probe, 'timeupdate', 5000).catch(() => {})
    probe.currentTime = 1e9
    await measured
  }
  const duration = isFinite(probe.duration) ? probe.duration : 0
  const width = kind === 'video' ? ((probe as HTMLVideoElement).videoWidth || 0) : 0
  const height = kind === 'video' ? ((probe as HTMLVideoElement).videoHeight || 0) : 0
  probe.src = ''
  probe.load()
  return { duration, width, height }
}

/** Read intrinsic dimensions from an image file URL. */
export async function probeImage(url: string): Promise<MediaMeta> {
  const probe = getImageProbe()
  probe.src = url
  await new Promise<void>((resolve, reject) => {
    probe.onload = () => resolve()
    probe.onerror = () => reject(new Error('failed to load image'))
  })
  return { duration: 0, width: probe.naturalWidth || 0, height: probe.naturalHeight || 0 }
}

/** Draw a thumbnail frame from a video at a given time (seconds). Returns a
 *  data URL, or null if rendering isn't possible (e.g. no canvas support). */
export async function videoThumbnail(url: string, at: number, size = 160): Promise<string | null> {
  const video = getVideoProbe()
  video.src = url
  try {
    await waitForEvent(video, 'loadedmetadata')
    if (at > 0 && at < video.duration) {
      video.currentTime = at
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve()
        video.currentTime = at
      })
    }
    const width = video.videoWidth || size
    const height = video.videoHeight || size
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    // Letterbox into the square.
    const scale = Math.min(size / width, size / height)
    const dw = width * scale
    const dh = height * scale
    const dx = (size - dw) / 2
    const dy = (size - dh) / 2
    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(video, dx, dy, dw, dh)
    return canvas.toDataURL('image/jpeg', 0.7)
  } finally {
    video.src = ''
    video.load()
  }
}

/** Draw a thumbnail from an image URL, letterboxed into a square. */
export async function imageThumbnail(url: string, size = 160): Promise<string | null> {
  const img = getImageProbe()
  try {
    // Listen first, then set the source: the other way round waits for ever.
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('failed to load image'))
      img.src = url
    })
    const width = img.naturalWidth || size
    const height = img.naturalHeight || size
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const scale = Math.min(size / width, size / height)
    const dw = width * scale
    const dh = height * scale
    const dx = (size - dw) / 2
    const dy = (size - dh) / 2
    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(img, dx, dy, dw, dh)
    return canvas.toDataURL('image/jpeg', 0.7)
  } finally {
    img.src = ''
  }
}

/** Draw a simple audio thumbnail (waveform placeholder). */
export function audioThumbnail(size = 160): string {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#1a1a1a'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#6366f1'
  ctx.lineWidth = 2
  ctx.beginPath()
  const barCount = 12
  for (let i = 0; i < barCount; i++) {
    const h = 10 + Math.random() * 60
    const x = (i / barCount) * size + size / barCount / 2
    const y0 = size / 2 - h / 2
    ctx.moveTo(x, y0)
    ctx.lineTo(x, y0 + h)
  }
  ctx.stroke()
  return canvas.toDataURL('image/png')
}
