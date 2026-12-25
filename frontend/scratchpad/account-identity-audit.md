# Account Identity Audit Report (READ-ONLY)

## Summary
Backend identity handling is structurally correct: distinct users per email, UUID primary keys, session lookup by token hash. The reported "same profile/user ID across accounts" is caused by the frontend displaying a hardcoded mock user (`'me'`) rather than the authenticated account user, plus a shared persisted local store (`hopomo-local`) that is not keyed to the signed-in user.

## Confirmed bugs

### 1. Frontend profile uses mock data, not authenticated user
- `frontend/src/shared/store/appStore.ts:113-119` `useMe()` returns `{ ...base, ...patch, ... }` where `base = useApp(s => s.data!.me)` and `s.data` comes from `mockRepository` (`repository.ts:12-24`) loading `src/shared/data/mock.ts:23` (`me: user('me', 'Your Name', 'you', ...)`).
- Result: every signed-in account sees the same mock profile and the same id `'me'`, regardless of auth user. Authenticated `useAuth().user` is only used for `verified` flag.

### 2. Shared persisted local state across accounts
- `frontend/src/shared/store/appStore.ts` persisted under name `'hopomo-local'` (`version: 3`) with `partialize` storing all `initial` keys including `myProfile`, `followed`, `liked`, etc.
- This storage is not keyed by user id or session. Signing into another account reuses the previous account's `myProfile` patch, likes, follows, etc.
- `continueAsGuest` and signOut do not clear `hopomo-local`.

### 3. authStore persistence of guest only is okay, but no reset on account switch
- `authStore.ts` partializes only `guest`, so user state is refreshed via `fetchMe()` on init. This part is fine.
- However `signIn` calls `refresh()` which sets user correctly; profile still comes from mock (bug #1).

## Potential issues (not confirmed)
- Backend `getSessionUser` returns user fields; `/api/auth/me` maps `request.user`. Need to verify auth middleware attaches correct user. (Likely fine.)
- Google OAuth mapping: not inspected in detail; verify `google-oauth.service.ts` does not reuse a single user. Recommend audit.
- SQLite `users.email` unique index allows null duplicates; phone uniqueness similar. Could allow multiple passwordless users with null email. Minor.
- `loginUser` lowercases identifier but DB username stored lowercased; okay. Email stored lowercased in registration. Good.
- Session cookie `sameSite: lax`, path `/`; logout clears. Good.

## Backend findings (confirmed good)
- Registration: `randomUUID()` for user id and account id; transaction inserts user + authAccount; unique constraints on username/email. Distinct users per email.
- Login: resolves user by email/username, verifies password hash, creates session bound to `user.id`.
- Session: `createSession(userId)`, `getSessionUser` joins sessions→users by token hash. Correct.
- `/me`: `requireAuth` then returns `request.user`. Correct.

## Minimal safe fix (do not implement yet)
1. Make `useMe()` derive identity from `useAuth().user` (id, username, displayName, email, avatarUrl, bio, verified) merged with local `myProfile` patch, with fallback to mock only when signed out.
2. Key `hopomo-local` persistence by authenticated user id (or clear on signOut/signIn). At minimum, clear `myProfile` and per-user lists on logout/account switch.
3. Ensure `signOut` resets appStore user-scoped state.
4. Audit Google OAuth service for account mapping.

## Test plan
- Register two users A and B with distinct emails.
- Login as A → `/api/auth/me` returns A's id; UI profile shows A.
- Logout, login as B → different id; profile shows B.
- Refresh while B logged in → still B.
- Verify DB has two distinct user rows.
- Verify no cross-account `myProfile` leakage after switching.
- Test Google OAuth separately.

## Security
- No secrets exposed. No DB modifications performed.
