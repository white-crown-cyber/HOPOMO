// Report, block, and the account actions that cannot be undone.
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

export interface BlockedPerson { id: string; username: string; displayName: string; avatarUrl: string | null }

export type ReportType = 'post' | 'user' | 'comment' | 'story' | 'message' | 'crew'
export const sendReport = (type: ReportType, targetId: string, reason: string) => call('/social/reports', 'POST', { type, targetId, reason })
export const saveBlock = (userId: string, on: boolean) => call(`/social/blocks/${userId}`, on ? 'PUT' : 'DELETE')
export const fetchBlocked = () => call<{ people: BlockedPerson[] }>('/social/blocks').then((r) => r.people)
export const signOutEverywhere = () => call('/auth/logout-all', 'POST')
export const fetchHasPassword = () => call<{ hasPassword: boolean }>('/auth/account').then((r) => r.hasPassword)
export const deleteAccount = (confirm: string) => call('/auth/delete-account', 'POST', { confirm })
