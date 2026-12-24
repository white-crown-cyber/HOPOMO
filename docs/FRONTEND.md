# HOPOMO frontend

## Run
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # type check and production build
```
Node.js 20 or newer. No new packages were added.

## Where things live (inside frontend/)
| What | Where |
| --- | --- |
| Routes | src/app/App.tsx |
| Navigation, top bar, breakpoints | src/app/layouts/ |
| Screens | src/features/<name>/ |
| Quick Create gesture | src/features/create/QuickCreate.tsx |
| Data models | src/shared/types/models.ts |
| Sample data | src/shared/data/mock.ts |
| API integration point | src/shared/services/repository.ts and the actions in src/shared/store/appStore.ts |
| Colours, spacing, motion | src/styles/theme.css |
| Logo | src/shared/config/brand.ts, src/assets/brand/, public/brand/, public/favicon.ico |
| Original logo, unchanged | brand-source/ |
| Image and video fallbacks | src/shared/components/Media.tsx, Avatar.tsx |

## Replacing the logo
Keep the same file names and replace: src/assets/brand/logo-mark.png, the files in public/brand/ and public/favicon.ico.

## Frontend only: not real yet
- Sign-in with a real account exists (see "Sign-in and guests" below), but there are no real users, posts or database-backed content yet. All people and posts are samples.
- Likes, follows, comments, bookmarks, Signature edits, text and photo posts are saved in this browser only.
- Video posts last until the page is reloaded.
- Messages are never delivered, so new ones stay "Relaying". "Received" and "Seen" appear only on sample messages.
- Signature visibility is applied on screen only. A server must enforce it before any real use.
- Block, report and account deletion are not built. All are needed before public release.
- No service worker: the app does not open from scratch without a connection.
- Share copies a link to this computer's local address.
- The /editor page from the starter is still there but not linked, because it only imports files.
- The backend implements email/password sessions plus Google sign-in at `http://localhost:4000` (change with `VITE_API_URL` in `frontend/.env`).

## Sign-in and guests
- `/welcome` is the first screen for anyone who is not signed in: Continue with Google, Continue with email (sign in or create account), or Continue as guest. Code: `src/features/auth/`.
- Account state: `src/shared/store/authStore.ts`. Server calls: `src/shared/services/authApi.ts`. The session is the backend's HttpOnly cookie; only the "guest" choice is stored in this browser.
- `src/shared/hooks/useAuthBoot.ts` checks the session when the app opens and reads the Google result from `/?auth=success` or `/?auth_error=<code>`.
- The backend must run at `http://localhost:4000` (change with `VITE_API_URL` in `frontend/.env`). Google sign-in also needs `FRONTEND_URL` and the Google settings in `backend/.env`.
- Guests can browse everything that exists today. Nothing is blocked for guests yet because posts, messages and profiles are still sample data stored in this browser. Signed-in names are shown in Settings only; the Signature page still shows the sample person until the backend has users and posts.

## Premium redesign (current)

**Routes:** `/` Home (For You · Bonds · Following · Explore, kept in `?feed=`), `/snips`, `/relay/:chatId?`, `/profile`, `/profile/edit`, `/profile/activity`, `/profile/settings`, `/profile/:userId`, `/search?q=`, `/post/:postId`, `/create/:kind`. Old `/signature/*` links redirect to `/profile`.

**Removed:** the user-made Signature system (drawing pad, typed signature, visibility, Edit Signature, signature card and stat). Likes are plain Likes again; the pen-signature glyph is only the Like and Profile icon.

**Bonds:** the user-facing name of the old Circle. Code still says `useCircle` on purpose.

**Theme:** `src/styles/theme.css` holds dark and light tokens; `useTheme` sets `<html data-theme>`; Settings has System / Light / Dark. index.html sets it before first paint.

**Like icon:** `LikeIcon` in `src/shared/icons/icons.tsx` is one continuous stroke traced by hand from the supplied icon sheet (the sheet is too small to use as a raster), so it can redraw with stroke-dashoffset. The traced path follows the original's shape, not pixel for pixel. Animations are in `icons.css`.

**Bottom bar:** shown only on Home, Snips, Relay and profiles (`AppLayout.tsx`, `navPaths`). Hidden on settings, editing, details, chats, search, and while a comment sheet is open.

**Comments:** `BottomSheet` + `CommentsSheet`, same on Home and Snips. Opens at about half height; drag the handle to expand or dismiss.

**Still frontend-only:** Profile Visits is a sample list; messages stay "Relaying"; no report, block or account deletion; not tested on a real phone.


## Glass refinement (latest)

- **Names:** the Profile page is called **Signature** in the UI (nav, Edit Signature, Signature Visits, Signature Banner/Picture/Name/ID). Routes and code names are still `/profile`, `features/profile`. This is only a label; the old user-made signature (drawing pad) stays removed.
- **Theme tokens** (`src/styles/theme.css`): `--line` for dividers, `--border` for control borders (light: near-black, dark: white), `--glass-border`, `--pill-border`, `--glass-soft`, `--nav-bg`, `--blur`. Use these, never hardcode border colours.
- **Dark background:** `--bg-top` draws pure black in the two top corners fading into `--bg`.
- **Glass:** bottom bar, upper-navigation pills, header icon buttons, menus and the Home header use a light blur (`--blur`). It falls back to solid fills when `backdrop-filter` is unsupported or `prefers-reduced-transparency` is set.
- **Snips:** full screen behind the glass bar. The timeline opens only when the person taps to pause (`userPaused` ref in `SnipsPage.tsx`); scrolling never opens it. Comment, Send and More open as bottom sheets; the sheet publishes `--sheet-h` and the video shrinks above it (`object-fit: contain`).
- **Banner:** `User.banner` (data URL, resized to 1400px) is set in Edit Signature; the page shows it with a fade into the background.