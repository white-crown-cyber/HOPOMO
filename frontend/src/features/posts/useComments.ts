import { useCallback, useEffect, useState } from 'react'
import { fetchComments, saveCommentLike, sendComment, type ApiComment } from '../../shared/services/socialApi'
import { toast } from '../../shared/components/toast'
import { usePostCache } from '../../shared/store/postCache'
import { toUser, useRemoteAuthors } from '../../shared/store/remoteAuthors'

const toComment = ({ id, authorId, text, createdAt, parentId, likes, likedByMe }: ApiComment) => ({ id, authorId, text, createdAt, parentId, likes, likedByMe })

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

  async function send(text: string, parentId?: string): Promise<boolean> {
    setSending(true)
    try {
      const saved = await sendComment(postId, text, parentId)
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

  function like(id: string) {
    const flip = () => {
      const cache = usePostCache.getState()
      cache.setComments(postId, (cache.comments[postId] ?? []).map((c) => (c.id === id
        ? { ...c, likedByMe: !c.likedByMe, likes: (c.likes ?? 0) + (c.likedByMe ? -1 : 1) } : c)))
    }
    const on = !(usePostCache.getState().comments[postId] ?? []).find((c) => c.id === id)?.likedByMe
    flip()
    void saveCommentLike(id, on).catch(() => { flip(); toast('Could not save. Check your connection.') })
  }

  return { comments: comments ?? [], failed: failed && !comments, sending, reload, send, like }
}
