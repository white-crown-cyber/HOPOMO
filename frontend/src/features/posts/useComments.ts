import { useCallback, useEffect, useState } from 'react'
import { fetchComments, sendComment, type ApiComment } from '../../shared/services/socialApi'
import { toast } from '../../shared/components/toast'
import { usePostCache } from '../../shared/store/postCache'
import { toUser, useRemoteAuthors } from '../../shared/store/remoteAuthors'

const toComment = ({ id, authorId, text, createdAt }: ApiComment) => ({ id, authorId, text, createdAt })

export function useComments(postId: string) {
  const comments = usePostCache((s) => s.comments[postId])
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)

  const reload = useCallback(() => {
    setFailed(false)
    fetchComments(postId)
      .then((list) => {
        useRemoteAuthors.getState().setMany(list.flatMap((c) => (c.author ? [toUser(c.author)] : [])))
        usePostCache.getState().setComments(postId, list.map(toComment))
      })
      .catch(() => setFailed(true))
  }, [postId])

  useEffect(reload, [reload])

  async function send(text: string): Promise<boolean> {
    setSending(true)
    try {
      const saved = await sendComment(postId, text)
      const cache = usePostCache.getState()
      cache.setComments(postId, [...(cache.comments[postId] ?? []), toComment(saved)])
      return true
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Comment could not be posted.')
      return false
    } finally {
      setSending(false)
    }
  }

  return { comments: comments ?? [], failed: failed && !comments, sending, reload, send }
}
