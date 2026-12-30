// Signing out everywhere and deleting my own account.
import { eq, inArray, or } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import {
  authAccounts, blocks, commentLikes, followRequests, follows, hiddenPosts, readNotes, messageRequests, messages, postComments, postLikes,
  postReposts, postSaves, posts, chatPrefs, messageHidden, messageReactions, messageStars, pollVotes, reports, sessions, postViews, pushSubscriptions, callPermissions, signatureVisits, stories, storyViews, users, verificationCodes,
} from '../../../db/schema.js'
import { leaveAllCrews } from '../../relay/services/crew.service.js'
import { deleteAllMediaOf } from '../../media/services/storage.service.js'
import { verifyPassword } from '../../../shared/security/password.js'

export async function revokeAllSessions(userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId))
}

export async function hasPassword(userId: string): Promise<boolean> {
  const rows = await db.select({ hash: authAccounts.passwordHash }).from(authAccounts).where(eq(authAccounts.userId, userId))
  return rows.some((r) => !!r.hash)
}

// Deleting needs the password; an account made with Google types its Signature ID instead.
export async function deleteAccount(userId: string, confirm: unknown): Promise<'deleted' | 'wrong'> {
  if (typeof confirm !== 'string' || !confirm) return 'wrong'
  const [user] = await db.select({ username: users.username }).from(users).where(eq(users.id, userId)).limit(1)
  if (!user) return 'wrong'
  const accounts = await db.select({ hash: authAccounts.passwordHash }).from(authAccounts).where(eq(authAccounts.userId, userId))
  const hash = accounts.find((a) => a.hash)?.hash
  const ok = hash ? await verifyPassword(confirm, hash) : confirm.trim().replace(/^@/, '').toLowerCase() === user.username
  if (!ok) return 'wrong'

  // Crews first: ownership passes on and empty ones are removed.
  await leaveAllCrews(userId)
  const myPosts = db.select({ id: posts.id }).from(posts).where(eq(posts.authorId, userId))
  const myComments = db.select({ id: postComments.id }).from(postComments).where(eq(postComments.authorId, userId))
  const goneComments = db.select({ id: postComments.id }).from(postComments)
    .where(or(eq(postComments.authorId, userId), inArray(postComments.postId, myPosts), inArray(postComments.parentId, myComments)))
  const myStories = db.select({ id: stories.id }).from(stories).where(eq(stories.authorId, userId))
  // All at once, so a failure leaves the account as it was. Children first.
  await db.batch([
    db.delete(postLikes).where(or(eq(postLikes.userId, userId), inArray(postLikes.postId, myPosts))),
    db.delete(commentLikes).where(or(eq(commentLikes.userId, userId), inArray(commentLikes.commentId, goneComments))),
    // Replies to my comments go with them.
    db.delete(postComments).where(inArray(postComments.parentId, myComments)),
    db.delete(postComments).where(or(eq(postComments.authorId, userId), inArray(postComments.postId, myPosts))),
    db.delete(storyViews).where(or(eq(storyViews.userId, userId), inArray(storyViews.storyId, myStories))),
    db.delete(stories).where(eq(stories.authorId, userId)),
    db.delete(postSaves).where(or(eq(postSaves.userId, userId), inArray(postSaves.postId, myPosts))),
    db.delete(postReposts).where(or(eq(postReposts.userId, userId), inArray(postReposts.postId, myPosts))),
    db.delete(messages).where(or(eq(messages.senderId, userId), eq(messages.recipientId, userId))),
    db.update(messages).set({ postId: null }).where(inArray(messages.postId, myPosts)),
    db.delete(messageReactions).where(eq(messageReactions.userId, userId)),
    db.delete(messageStars).where(eq(messageStars.userId, userId)),
    db.delete(messageHidden).where(eq(messageHidden.userId, userId)),
    db.delete(pollVotes).where(eq(pollVotes.userId, userId)),
    db.delete(chatPrefs).where(eq(chatPrefs.userId, userId)),
    db.delete(callPermissions).where(or(eq(callPermissions.userA, userId), eq(callPermissions.userB, userId))),
    db.delete(postViews).where(or(eq(postViews.userId, userId), inArray(postViews.postId, myPosts))),
    db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)),
    db.delete(messageRequests).where(or(eq(messageRequests.userId, userId), eq(messageRequests.otherId, userId))),
    db.delete(follows).where(or(eq(follows.followerId, userId), eq(follows.followeeId, userId))),
    db.delete(followRequests).where(or(eq(followRequests.requesterId, userId), eq(followRequests.targetId, userId))),
    db.delete(signatureVisits).where(or(eq(signatureVisits.ownerId, userId), eq(signatureVisits.visitorId, userId))),
    db.delete(blocks).where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId))),
    // Reports this person made. Reports about them stay until a moderator has dealt with them,
    // so deleting an account does not erase what was reported.
    db.delete(reports).where(eq(reports.reporterId, userId)),
    db.delete(hiddenPosts).where(or(eq(hiddenPosts.userId, userId), inArray(hiddenPosts.postId, myPosts))),
    db.delete(readNotes).where(eq(readNotes.userId, userId)),
    db.delete(posts).where(eq(posts.authorId, userId)),
    db.delete(verificationCodes).where(eq(verificationCodes.userId, userId)),
    db.delete(sessions).where(eq(sessions.userId, userId)),
    db.delete(authAccounts).where(eq(authAccounts.userId, userId)),
    db.delete(users).where(eq(users.id, userId)),
  ])
  // Not waited for: the account is already gone, and the files can take a while.
  void deleteAllMediaOf(userId)
  return 'deleted'
}
