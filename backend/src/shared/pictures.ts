// Uploaded Signature pictures are stored as text in the database. Lists carry a short address instead,
// and the browser fetches (and keeps) each picture once.
export function pictureUrl(userId: string, value: string | null, updatedAt: Date | null | undefined, kind: 'avatar' | 'banner'): string | null {
  return value?.startsWith('data:') ? `/api/pictures/${userId}/${kind}?v=${updatedAt?.getTime() ?? 0}` : value
}
export const isPictureAddress = (value: unknown) => typeof value === 'string' && value.startsWith('/api/pictures/')
