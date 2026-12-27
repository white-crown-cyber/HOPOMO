// Blocking changes what many screens show, so what this device already holds is read again.
import { saveBlock } from '../../shared/services/safetyApi'
import { loadPerson } from '../../shared/services/sync'
import { useApp } from '../../shared/store/appStore'
import { usePostCache } from '../../shared/store/postCache'

export async function block(userId: string) {
  await saveBlock(userId, true)
  for (const post of Object.values(usePostCache.getState().posts)) if (post.authorId === userId) useApp.getState().forgetPost(post.id)
  useApp.setState((s) => ({ followed: s.followed.filter((id) => id !== userId), requested: s.requested.filter((id) => id !== userId) }))
  await refresh(userId)
}

export async function unblock(userId: string) {
  await saveBlock(userId, false)
  await refresh(userId)
}

async function refresh(userId: string) {
  await useApp.getState().load()
  await loadPerson(userId).catch(() => {}) // they may have blocked me too
}
