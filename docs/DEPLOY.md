# Putting Hopomo online

One Node server serves both the API and the built app, so there is a single address and the sign-in cookie works without extra setup. Nothing here has been run on a real host yet.

## What you need
- A Node 22 host with HTTPS. If it blocks email ports (Render's free plan does), use `docs/email-script.gs` and set `EMAIL_SCRIPT_URL` and `EMAIL_SCRIPT_KEY`.
- A Turso database, a Cloudinary account, a Gmail app password and a Google OAuth client.

## Settings (host's environment variables, never in Git)
The names are listed in `backend/.env.example`. On the live server also set:

| Name | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | `https://your-address` |
| `GOOGLE_CALLBACK_URL` | `https://your-address/api/auth/google/callback` (add it in Google Cloud too) |
| `TRUST_PROXY` | `1` |
| `AUTO_UPDATE_DATABASE` | `1` (adds missing tables and columns at start) |
| `AUTH_SECRET` | a new long random value, not the one used on your computer |

## Build and start
```
npm --prefix backend ci --include=dev
npm --prefix frontend ci --include=dev
npm --prefix backend run build
npm --prefix frontend run build
cd backend && npm start
```
Health check: `/api/health`.

## Admin
Sign up in the app, verify the email, then in `backend/` run `npm run make-admin -- you@example.com`. It uses the database in the settings it can see. Settings in the app then shows **Moderation**.

## Backups
- `npm run backup` (in `backend/`) writes `backend/backups/hopomo-<time>.sql`. Do it before every update and at least weekly, and keep a copy somewhere else.
- The file holds emails and password hashes. Never share it or commit it.
- `npm run restore -- backups/<file>.sql` works only on a database with no accounts, so restore into a new, empty one and point the server at it.
- Photos, videos and voice messages live in Cloudinary and are not in this file.

## Going back after a bad update
Deploy the previous commit. Database changes only add things, so older code still runs. Restore a backup only if data was damaged.

## Before inviting people
- [ ] Sign up, email code, sign in, forgot password, Google sign-in
- [ ] Post a photo and a video, a story and a voice message (real Cloudinary; the server now asks Cloudinary for the real size and length, at most 500 such checks an hour on the free plan)
- [ ] The same on an iPhone and an Android phone
- [ ] Studio export on both phones
- [ ] Report a post, remove it, suspend and restore a test account
- [ ] Make one backup and restore it into an empty database
- [ ] Privacy Policy and Terms read by someone who knows the law
