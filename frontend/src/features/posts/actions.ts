import { toast } from '../../shared/components/toast'
import { copyText } from '../../shared/utils/clipboard'

export const postUrl = (postId: string) => `${location.origin}/post/${postId}`

export async function copyLink(postId: string) {
  toast((await copyText(postUrl(postId))) ? 'Link copied' : 'Could not copy the link')
}

export async function copyPostText(text: string) {
  toast((await copyText(text)) ? 'Text copied' : 'Could not copy the text')
}

// Uses the phone's share sheet when there is one, otherwise copies the link.
export async function sharePost(postId: string) {
  if (!navigator.share) return copyLink(postId)
  try {
    await navigator.share({ title: 'HOPOMO', url: postUrl(postId) })
  } catch (error) {
    if ((error as Error).name !== 'AbortError') toast('Could not share the link')
  }
}
