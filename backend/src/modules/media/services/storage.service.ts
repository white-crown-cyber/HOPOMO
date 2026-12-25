// Everything that knows where photos and videos are kept lives in this file.
// Cloudinary is used during development; moving to Cloudflare R2 means replacing this file
// (and the upload step in frontend/src/shared/services/mediaApi.ts).
import { createHash } from 'node:crypto'

export type MediaKind = 'photo' | 'video'

export const MAX_VIDEO_SECONDS = 60

const FORMATS: Record<MediaKind, string> = {
  photo: 'jpg,png,webp',
  video: 'mp4,mov,webm',
}

const resourceType = (kind: MediaKind) => (kind === 'photo' ? 'image' : 'video')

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
export function createUploadTicket(userId: string, kind: MediaKind, now = Date.now()): UploadTicket | null {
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

export function isOwnedMediaUrl(url: string, userId: string, kind: MediaKind): boolean {
  const c = config()
  if (!c) return false
  const prefix = `https://res.cloudinary.com/${c.cloudName}/${resourceType(kind)}/upload/`
  if (!url.startsWith(prefix) || /[?#\s]|\.\./.test(url)) return false
  // Only the plain uploaded address: an optional version, then the account's own folder.
  const rest = url.slice(prefix.length).replace(/^v\d+\//, '')
  return rest.startsWith(`${folderFor(userId)}/`)
}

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
