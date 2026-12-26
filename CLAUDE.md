# CLAUDE.md — Cupid (called Our Hub until 26 Dec 2026)

Private couple app (Faris + Menna "Manmony", both on iPhone). Full product spec:
`docs/SPEC.md` — read it before starting any phase. Build in the order of SPEC §9 and finish
each phase (working on a real iPhone) before starting the next.

The owner is a medical graduate, not a professional developer. Explain setup steps that need
his Google or GitHub account in plain, numbered steps, and keep the code simple to maintain.

## First-time setup (do this automatically before phase 0)
The owner works on a MacBook Air (Apple Silicon, macOS) and asked you to install whatever is
missing yourself. Check first, install only what's missing, and tell him in one line what you did.
1. `git --version` — if missing, run `xcode-select --install` and ask him to click **Install**
   in the macOS dialog, then wait and re-check.
2. `node -v` (need v20+) — if missing, install without admin rights using nvm:
   `curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash`, load it
   (`export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"`), then `nvm install --lts`.
   Never use sudo; never ask him for his Mac password.
3. `gh --version` — if missing, install the GitHub CLI without sudo (download the macOS arm64
   release zip from github.com/cli/cli into `~/.local/bin`) and run `gh auth login --web`;
   he signs in to his existing GitHub account in the browser.
4. `npx @google/clasp --version` works through npm; run `npx @google/clasp login` and have him
   sign in with his Google account. Before that he must switch on "Google Apps Script API" at
   https://script.google.com/home/usersettings (tell him exactly that).
5. `git init` in this folder, first commit, then run `npm test` to confirm the parser passes.

## Stack
- `frontend/` — Vite + React + TypeScript PWA (`vite-plugin-pwa`), plain CSS with variables.
  Deployed to GitHub Pages by a GitHub Actions workflow on push to `main`.
- `backend/` — Google Apps Script (V8), managed with `clasp`. One `doPost` router.
  Data in one Google Sheet (one tab per table, schema in SPEC §6). Photos in a private Drive folder.
- Everything must stay **free**: no paid servers, databases, APIs or Apple developer account.

## Commands
- All tests: `npm test` (parser, core logic and the whole router)
- Front end: `cd frontend && npm run dev` / `npm run build`
- Try the app without real data: `node backend/tests/mockServer.js` (real Code.js on fake
  Google services; test PINs Faris 1111, her 2222, SMS token `test-sms-token`), then
  `cd frontend && VITE_API_URL=http://localhost:8787 npm run dev` (both in `.claude/launch.json`).
- `backend/tests/router.test.js` runs the whole `doPost` router in Node; add a check there for
  every new action.
- Back end: `cd backend && npx clasp push` then
  `npx clasp redeploy <DEPLOYMENT_ID> -d "<note>"` (clasp v3; id in `docs/SETUP.md`) — always redeploy to the **same deployment
  id** so the web app URL never changes (her Shortcut and the front end depend on it).

## Rules
- `backend/nbeSmsParser.js` is tested against real bank SMS. Never change it without adding or
  updating a test in `backend/tests/` and running `npm test`. Test fixtures use made-up names.
- Keep backend business logic in plain functions that also run in Node, so they can be tested
  without Apps Script (same `if (typeof module !== 'undefined')` export pattern as the parser).
- Secrets (PINs, `SMS_TOKEN`, push keys and subscriptions) live in Apps Script **Script Properties**, never in
  the repo or the front end. The front end only knows the web app URL.
- Every API call checks the token and the per-table permissions in SPEC §3. Faris is read-only
  on her Money, Read, Watch and To-do data except reactions and comments.
- Locked "open when" letters: the server must not return the body before it unlocks.
- Money is EGP only; store amounts as numbers, format in the UI.
- All dates and times in Africa/Cairo (`appsscript.json` timeZone is set; use it in date math).
- Mobile first for iPhone Safari: safe-area insets, 44 px tap targets, no hover-only UI,
  `apple-mobile-web-app-capable`, `apple-touch-icon`, theme colour, standalone display.
- All UI strings in one file (`frontend/src/strings.ts`) so Arabic/RTL can be added later.

## Apps Script gotchas
- Send requests as `fetch(url, { method: 'POST', body: JSON.stringify(payload) })` with
  `Content-Type: text/plain;charset=utf-8`. A JSON content type triggers a CORS preflight that
  Apps Script cannot answer. Return `ContentService.createTextOutput(JSON.stringify(x))
  .setMimeType(ContentService.MimeType.JSON)`; the 302 redirect to googleusercontent is normal.
- Wrap every write in `LockService.getScriptLock()` — both phones and the SMS Shortcut can
  write at the same moment.
- Reading a whole tab with `getDataRange().getValues()` once per request is faster than many
  small reads; cache the Sheet and header maps per request.
- Deployment settings: execute as the owner, access "Anyone" (the token check is the security).
- The Shortcut sends `Content-Type: application/json`; read it from `e.postData.contents`.
- External APIs (TVmaze, Open Library, Wikipedia for movies) are called from Apps Script with `UrlFetchApp`.
- Notifications are standard web push, sent by the server (`sendPush_` in `Code.js`) to each
  phone's subscription; there is no ntfy any more (it blocks web apps since 17 Dec 2026). Keys and
  subscriptions are Script Properties `PUSH_KEYS` (never change it: every phone would have to turn
  notifications on again) and `PUSH_SUBS`; how each send went is in the `PushLog` tab.
  On iPhone it only works from the Home Screen icon. The phone side is `frontend/src/push.ts` and
  `frontend/public/push-sw.js`.
- Apps Script has no elliptic-curve crypto, so `backend/webPushLib.js` is a generated bundle:
  edit `backend/webpush/src.mjs`, then `npm run build:webpush` and `npm test`.

## Repo layout
```
CLAUDE.md
docs/SPEC.md                product spec (source of truth)
docs/SHORTCUT_SETUP.md      steps for the bank-SMS automation on her iPhone
backend/appsscript.json     Apps Script manifest
backend/nbeSmsParser.js     bank SMS parser (tested)
backend/webPushLib.js       notification crypto (generated, see gotchas)
backend/tests/              Node tests
frontend/                   PWA (to be scaffolded in phase 0)
```
