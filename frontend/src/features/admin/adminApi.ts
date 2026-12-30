async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/admin${url}`, {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new Error('Could not reach the server. Check your connection.') })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string }
  if (!res.ok || !data.success) throw new Error(data.message ?? 'Something went wrong. Please try again.')
  return data as T
}

export interface Person { id: string; username: string; displayName: string; suspended: boolean; admin: boolean }
export interface Report {
  id: string
  type: 'post' | 'user' | 'comment' | 'story' | 'message' | 'crew'
  copy?: string // taken when it was reported
  exists?: boolean
  reason: string
  createdAt: number
  resolution?: string
  reporter?: Person
  about?: Person
  post?: { id: string; kind: 'text' | 'photo' | 'video'; text: string; mediaUrl?: string; posterUrl?: string; removed: boolean }
}
export interface Entry { id: string; action: string; type: string; note: string; snapshot: string; admin: string; createdAt: number }
export type Action = 'remove' | 'restore' | 'suspend' | 'unsuspend' | 'dismiss'

export const fetchReports = (done: boolean) => call<{ reports: Report[] }>(`/reports${done ? '?done=1' : ''}`).then((r) => r.reports)
export const fetchLog = () => call<{ entries: Entry[] }>('/log').then((r) => r.entries)
export const act = (reportId: string, action: Action, note: string) => call(`/reports/${reportId}`, { action, note })
