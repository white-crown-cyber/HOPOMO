// Everything that knows where photos and videos are kept lives in this file.
// Cloudinary is used during development; moving to Cloudflare R2 means replacing this file
// (and the upload step in frontend/src/shared/services/mediaApi.ts).
import { createHash } from 'node:crypto'

export type MediaKind = 'photo' | 'video'
// Voice messages are stored like videos.
export type UploadKind = MediaKind | 'voice' | 'file' // a document sent in a message

export const MAX_VIDEO_SECONDS = 60

const FORMATS: Record<UploadKind, string> = {
  photo: 'jpg,png,webp',
  video: 'mp4,mov,webm',
  voice: 'webm,mp4,m4a,ogg',
  file: 'pdf,doc,docx,xls,xlsx,ppt,pptx,txt,csv,zip',
}

const resourceType = (kind: UploadKind) => (kind === 'photo' ? 'image' : kind === 'file' ? 'raw' : 'video')

// Each account uploads into its own folder, so a post can only point at the author's own files.
const folderFor = (userId: string) => `hopomo/${userId}`

function config() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim()
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim()
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null
}

export interface UploadTicket {
  url: string
  fields: Record<string, string>
}

// A signed, short-lived permission for the browser to upload one file. The secret never leaves the server.
export function createUploadTicket(userId: string, kind: UploadKind, now = Date.now()): UploadTicket | null {
  const c = config()
  if (!c) return null

  const signed: Record<string, string> = {
    allowed_formats: FORMATS[kind],
    folder: folderFor(userId),
    timestamp: String(Math.floor(now / 1000)),
  }
  const toSign = Object.keys(signed).sort().map((key) => `${key}=${signed[key]}`).join('&')
  const signature = createHash('sha1').update(toSign + c.apiSecret).digest('hex')

  return {
    url: `https://api.cloudinary.com/v1_1/${c.cloudName}/${resourceType(kind)}/upload`,
    fields: { ...signed, api_key: c.apiKey, signature },
  }
}

export function isOwnedMediaUrl(url: string, userId: string, kind: UploadKind): boolean {
  const c = config()
  if (!c) return false
  const prefix = `https://res.cloudinary.com/${c.cloudName}/${resourceType(kind)}/upload/`
  if (!url.startsWith(prefix) || /[?#\s]|\.\./.test(url)) return false
  // Only the plain uploaded address: an optional version, then the account's own folder.
  const rest = url.slice(prefix.length).replace(/^v\d+\//, '')
  return rest.startsWith(`${folderFor(userId)}/`)
}

// Recordings differ between phones, so every voice message is played as MP3.
export const voiceUrl = (url: string) => `${url.replace(/\.\w+$/, '')}.mp3`

// The addresses that are actually shown: compressed, and in a format every phone can play.
export function deliveryUrls(url: string, kind: MediaKind): { mediaUrl: string; posterUrl: string | null } {
  if (kind === 'photo') {
    return { mediaUrl: url.replace('/upload/', '/upload/c_limit,w_1600,q_auto,f_auto/'), posterUrl: null }
  }
  const stem = url.replace(/\.\w+$/, '')
  return {
    mediaUrl: `${stem.replace('/upload/', '/upload/q_auto,vc_h264/')}.mp4`,
    posterUrl: `${stem.replace('/upload/', '/upload/so_0,q_auto/')}.jpg`,
  }
}

// The name Cloudinary knows a file by, read back from any address we saved for it.
export function mediaIdFromUrl(url: string): { type: 'image' | 'video' | 'raw'; id: string } | null {
  // A document keeps its extension as part of its name.
  const raw = url.match(/^https:\/\/res\.cloudinary\.com\/[^/]+\/raw\/upload\/(?:v\d+\/)?(hopomo\/[^/]+\/[^/?#]+)$/)
  if (raw) return { type: 'raw', id: raw[1] }
  const match = url.match(/^https:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\/(?:.*\/)?(hopomo\/[^/]+\/[^/?#]+?)(?:\.\w+)?$/)
  return match ? { type: match[1] as 'image' | 'video', id: match[2] } : null
}

// Removing files never blocks deleting a post or an account: a failure is written to the terminal
// so the file can be removed by hand in Cloudinary.
export async function deleteMediaFile(url: string): Promise<void> {
  const c = config()
  const file = mediaIdFromUrl(url)
  if (!c || !file) return
  const signed: Record<string, string> = { invalidate: 'true', public_id: file.id, timestamp: String(Math.floor(Date.now() / 1000)) }
  const toSign = Object.keys(signed).sort().map((key) => `${key}=${signed[key]}`).join('&')
  const signature = createHash('sha1').update(toSign + c.apiSecret).digest('hex')
  try {
    const response = await fetch(`https://api.cloudinary.com/v1_1/${c.cloudName}/${file.type}/destroy`, {
      method: 'POST',
      body: new URLSearchParams({ ...signed, api_key: c.apiKey, signature }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) console.error(`Could not delete the file ${file.id}: Cloudinary answered ${response.status}`)
  } catch (error) {
    console.error(`Could not delete the file ${file.id}:`, error)
  }
}

// Everything one account ever uploaded, including files that never became a post.
export async function deleteAllMediaOf(userId: string): Promise<void> {
  const c = config()
  if (!c || !userId) return
  const headers = { Authorization: `Basic ${Buffer.from(`${c.apiKey}:${c.apiSecret}`).toString('base64')}` }
  for (const type of ['image', 'video', 'raw']) {
    const query = new URLSearchParams({ prefix: `${folderFor(userId)}/`, invalidate: 'true' })
    try {
      const response = await fetch(`https://api.cloudinary.com/v1_1/${c.cloudName}/resources/${type}/upload?${query}`, {
        method: 'DELETE', headers, signal: AbortSignal.timeout(15_000),
      })
      if (!response.ok) console.error(`Could not delete the ${type} files of ${folderFor(userId)}: Cloudinary answered ${response.status}`)
    } catch (error) {
      console.error(`Could not delete the ${type} files of ${folderFor(userId)}:`, error)
    }
  }
}

export const MAX_BYTES: Record<UploadKind, number> = { photo: 10 * 1024 * 1024, video: 50 * 1024 * 1024, voice: 8 * 1024 * 1024, file: 10 * 1024 * 1024 }
const MAX_SECONDS = { video: MAX_VIDEO_SECONDS + 1, voice: MAX_VIDEO_SECONDS + 5 } // recorders round differently

export type UploadCheck = { ok: true; seconds?: number } | { ok: false; message: string }

// The browser's word is not enough: Cloudinary is asked what was really uploaded.
// A file over the limit is removed. If Cloudinary cannot be asked, nothing is saved.
export async function checkUpload(url: string, kind: UploadKind): Promise<UploadCheck> {
  const c = config()
  const file = mediaIdFromUrl(url)
  const unknown: UploadCheck = { ok: false, message: 'That file could not be checked. Please try again.' }
  if (!c || !file) return unknown
  try {
    const path = file.id.split('/').map(encodeURIComponent).join('/')
    const response = await fetch(`https://api.cloudinary.com/v1_1/${c.cloudName}/resources/${file.type}/upload/${path}?media_metadata=true`, {
      headers: { Authorization: `Basic ${Buffer.from(`${c.apiKey}:${c.apiSecret}`).toString('base64')}` },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      console.error(`Could not check the file ${file.id}: Cloudinary answered ${response.status}`)
      return unknown
    }
    const info = (await response.json()) as { bytes?: unknown; duration?: unknown; video_metadata?: { format?: { duration?: unknown } } }
    const bytes = Number(info.bytes)
    // Cloudinary puts a video's length at the top or inside its extra details.
    const seconds = Number(info.duration ?? info.video_metadata?.format?.duration)
    if (!(bytes > 0)) return unknown
    let problem = ''
    if (bytes > MAX_BYTES[kind]) problem = `That file is too large. The limit is ${MAX_BYTES[kind] / 1024 / 1024} MB.`
    else if ((kind === 'video' || kind === 'voice') && seconds > MAX_SECONDS[kind]) problem = `Recordings can be up to ${MAX_VIDEO_SECONDS} seconds.`
    // A video whose length is not known cannot be allowed. Some phone recordings carry none; size still limits those.
    else if (kind === 'video' && !(seconds > 0)) {
      console.error(`No length reported for the video ${file.id}. Cloudinary sent: ${Object.keys(info).join(', ')}`)
      return unknown
    }
    if (problem) {
      await deleteMediaFile(url)
      return { ok: false, message: problem }
    }
    return { ok: true, seconds: seconds > 0 ? seconds : undefined }
  } catch (error) {
    console.error(`Could not check the file ${file.id}:`, error)
    return unknown
  }
}
