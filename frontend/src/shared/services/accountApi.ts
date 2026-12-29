// Preferences, password and signed-in devices.
async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api${url}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new Error('Could not reach the server. Check your connection.') })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string }
  if (!res.ok || !data.success) throw new Error(data.message ?? 'Something went wrong. Please try again.')
  return data as T
}

export type Audience = 'everyone' | 'bonded'
export type ActivityKind = 'follow' | 'like' | 'comment' | 'mention' | 'repost'
export interface Preferences { messageFrom: Audience; commentFrom: Audience; activityOff: ActivityKind[] }
export interface Device { id: string; device: string; signedInAt: number; current: boolean }

export const fetchPreferences = () => call<{ preferences: Preferences }>('/social/preferences').then((r) => r.preferences)
export const savePreferences = (patch: Partial<Preferences>) => call('/social/preferences', 'PUT', patch)
export const saveRead = (ids: string[]) => call('/social/activity/read', 'POST', { ids })
export const hidePost = (postId: string) => call(`/social/hidden/${postId}`, 'POST')
export const changePassword = (current: string, next: string) => call('/auth/change-password', 'POST', { current, next })
export const fetchDevices = () => call<{ devices: Device[] }>('/auth/devices').then((r) => r.devices)
export const signOutDevice = (id: string) => call(`/auth/devices/${id}`, 'DELETE')
