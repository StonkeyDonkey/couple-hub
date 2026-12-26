# Cupid — Product Spec

A private, pink, free web app for two people: Faris and Menna ("Manmony"). Both use iPhones.
It is a shared space for little notes and memories, plus her personal tools: budget, reading
tracker, TV tracker and to-do list. Faris can see everything; she asked for this.

Name: **Cupid** (called Our Hub until 26 Dec 2026; the web address still says `couple-hub`, and the names
the app saves its data under on the phones still say `ourhub`). Her name, both avatars and the start date of the
relationship are set in the Config sheet, never hard-coded.

---

## 1. Hard constraints

- **Free forever.** No paid servers, domains, App Store account or APIs.
- **iPhone first.** Installed from Safari with *Share → Add to Home Screen*, so it opens
  full-screen with its own icon. Design for a 390 px wide screen, safe areas, thumb reach.
- **Currency is EGP only.** Format as `1,250.50 EGP` (or `ج.م` in Arabic later).
- **Time zone is Africa/Cairo** everywhere (Apps Script project and date math).

## 2. Architecture

```
iPhone (Home Screen web app)                 Her iPhone: Shortcuts automation
   │  fetch POST (text/plain JSON)                │  POST bank SMS text
   ▼                                              ▼
Google Apps Script web app  ── one doPost router, token-checked ──
   │                    │                       │
Google Sheet         Drive folder            Apple web push (notifications)
(all data, 1 tab     (photos, private)
 per table)
```

| Part | Choice | Why |
|---|---|---|
| Front end | Vite + React + TypeScript, `vite-plugin-pwa`, plain CSS with variables | Real PWA: icon, full-screen, offline shell. Free hosting. |
| Hosting | GitHub Pages (via GitHub Actions) | Free, no banner, no iframe |
| Back end | Google Apps Script web app (V8), deployed with `clasp` | Free, never pauses, Faris already knows it |
| Database | One Google Sheet, one tab per table (schema in §6) | Faris can open, fix and back up data by hand |
| Photos | A private Drive folder; served through the API, cached on the phone | 15 GB free; photos never get a public link |
| Book data | Open Library search API (no key) | Free covers, authors and page counts |
| TV data | TVmaze API (no key) — called from Apps Script with `UrlFetchApp` | Free show search, seasons and episode lists |
| Movie data | English Wikipedia search API (no key), film pages only | Free titles, posters and a one-line description; Arabic titles are found too |
| Notifications | Web push straight from the app (phase 7) | Free, no extra app. Replaced ntfy.sh on 17 Dec 2026, when it began blocking web apps |

**No live updates.** The app polls `sync` every 30 s while visible and on resume; changes are
shown on screen instantly and saved in the background (optimistic UI).

## 3. Users, login and what each person sees

Two users: `faris` and `her`. Login is a 4–6 digit PIN per person, set in Script Properties.
A correct PIN returns a long-lived device token (saved in `localStorage`). Every API call
carries the token. The bank-SMS endpoint uses its own `SMS_TOKEN`.

| Area | Her | Faris |
|---|---|---|
| Home | Her home screen (§4.1) | His home screen (§4.1) |
| Us board, dates, letters, moods | Read and write | Read and write |
| Money | Full use | Read-only + alerts; can leave a ❤️ or a comment on a transaction |
| Read, Watch, To-do | Full use | Read-only; can react ❤️ and comment on reflections and finished books |
| Open-when letters | Opens letters once unlocked | Writes letters, sees which were opened |

## 4. Features

### 4.1 Home
- **Her home:** days-together counter, today's mood picker (if not set yet), newest note or
  memory from Faris, next countdown, budget left this month, current book and show.
- **His home:** her avatar showing her mood today, days-together counter, newest note from her,
  her budget at a glance (with any alert), next countdown, unread letters status.
- Both: a big "thinking of you" heart button → sends a notification to the other person.
- Both: **Cupid's arrows**. Cupid flies over the top right corner of the mood card. Every tap shoots an arrow
  into the avatar's heart (butterflies and hearts come out); one stays there until midnight. No limit per
  day: each person's arrows are counted per day and shown on Home, and every tap tells the other person.
  Taps made while a save is on its way go together (one total, one "shot 5 arrows" notification), so fast
  tapping stays light on the server. **Arrow streak:** days in a row on which both of them shot at least one
  (each day counts 1, like the note streak).

### 4.2 Us board
- Post a **note** (text, optional emoji sticker) or a **memory** (photo + caption + date of the
  memory). Shown as a pastel card wall, newest first; memories can be pinned.
- React with one tap (❤️ 🥹 😂 🥰), reply in a short thread.
- **Note streak:** days in a row on which both of them sent a note or photo note (like Snapchat). Shown
  on Home and on the board; the flame lights up once both have sent one today.
- Photos are resized in the browser to max 1600 px, JPEG ~80 %, before upload.

### 4.3 Days together and countdowns
- Start date in Config → "Day 1,234 together" plus milestones (100s, 365s) celebrated on Home.
- Countdowns: anniversary (repeats yearly), dates, trips, exams, birthdays. Each has a title,
  date, emoji and "repeats yearly" flag.

### 4.4 "Open when…" letters
- Faris (and she, if she wants) writes letters with a title like "Open when you're stressed
  before an exam" and an unlock rule: **a date** or **anytime** (she decides when she needs it).
- Locked letters show as sealed envelopes. **The server never sends the body of a locked
  letter** — not even to the author's partner device — until the unlock date has passed.
- Opening is recorded (`openedAt`) and the writer gets a notification.

### 4.5 Daily mood
- One tap a day from 7 moods: happy, loved, excited, tired, stressed, sad, sick; optional note.
- Her avatar on his Home shows the matching expression (and vice versa if he logs his).
- A small month calendar of moods in each person's profile.

### 4.6 Money (her budget) — envelope budgeting
**Model**
- Each month has **income** (InstaPay received, salary, manual entries) and **categories** with a
  monthly limit (envelopes). "To assign" = income − total limits. New month copies last
  month's limits.
- Default categories (editable, each with emoji and colour): Food & Drinks, Groceries,
  Transport, Health, Phone & Internet, Shopping, Subscriptions, Personal care, Gifts, Going out,
  Education, Other. Plus two system ones: **Cash to sort** and **Bank fees**.
- **Cash is a wallet, not an expense.** An ATM withdrawal moves money from the card to a
  "Cash wallet". She later splits it ("300 food, 200 transport") — those splits are the
  expenses. Unsplit cash stays visible as "Cash in wallet".

**Where transactions come from**
1. **Bank SMS** (automatic, §5). Parsed by `backend/nbeSmsParser.js`.
2. **Manual add**: amount, category, note, date; works for cash and anything the SMS missed.
3. **Paste SMS**: a button where she pastes a bank SMS if the automation didn't fire.

**Review inbox** ("To sort", badge count)
- Transfers to people, ATM withdrawals and possible-cash card payments land here.
- Possible cash (`maybeCash`) asks one question: **"Cash or purchase?"**
- Sorting a person or merchant offers "Always put X in Y" → saved as a Rule.
- Hidden fees found by `detectHiddenFee()` are saved as their own **Bank fees** rows.

**Screens**
- Month overview: total left, a ring per category (green → amber at 80 % → red at 100 %).
- Transactions list with filters (category, kind, needs review).
- "Last known balance" from the most recent SMS that had a balance, with its date, and a
  "My real balance is…" check that records the difference as "Untracked".
- Faris's view: same screens read-only, plus alerts when a category passes 80 % and 100 %.

### 4.7 Reading tracker
- Add a book by searching Open Library (title, author, cover, page count) or by hand.
- Shelves: Reading now, Want to read, Finished (with rating and finish date).
- **Reading sessions:** start/stop timer or quick log (minutes, from page → to page). Shows
  progress %, total time spent, pages per day, average minutes per session.
- **Weekend reading streak:** counts Thursdays, Fridays and Saturdays in a row; weekdays neither
  add to it nor break it. On those evenings she gets a reminder if she hasn't read yet.
- Notes and quotes per book (page number optional). Reflection when she finishes a book.

### 4.8 TV and movie tracker
- Add a show by searching TVmaze; seasons and episodes are pulled in once and stored.
- Tick episodes as watched (tap "Next episode" from Home). Progress per season.
- **Reflections** at three levels: episode, season, whole show — text + rating + optional
  mood emoji. Faris can react and comment.
- Status: Watching, Paused, Finished, Dropped.
- **Movies** have their own side of the Watch tab: search Wikipedia or add by hand, two lists (To watch,
  Watched), a star rating, and reflections on the whole movie that Faris can react to and comment on.

### 4.9 To-do
- Tasks with optional due date, priority (low/normal/high) and list (e.g. Personal, Study,
  Errands). Swipe to complete, completed tasks fold away. Today / Upcoming / All views.

## 5. Bank SMS pipeline

1. On her iPhone, a Shortcuts **Message** automation fires on any SMS containing `للمزيد`
   (every NBE transaction SMS has it) and runs immediately. Setup: `docs/SHORTCUT_SETUP.md`
   (a ready-made shortcut shared by link).
2. It POSTs `{ action: "sms", token: SMS_TOKEN, text, receivedAt }` to the Apps Script URL.
3. `doPost` → `parseNbeSms(text, receivedAt)`:
   - `ok: false` → append to **Unparsed** tab (Faris checks these; send them to Claude to
     extend the parser).
   - `ok: true` → skip if `dedupeKey` already exists → apply Rules → `detectHiddenFee(lastTx, tx)`
     → append to **Transactions** (and a Bank fees row if a fee was found) → alerts.
4. Known formats (all Arabic, EGP), covered by tests in `backend/tests/`:
   InstaPay received, InstaPay sent, card/phone payment (with balance), InstaPay bill payment,
   ATM withdrawal at another bank's machine (worded like a card payment; detected by
   `maybeCash` + the fee in the balance).
5. Shortcuts can be delayed (e.g. Low Power Mode), so manual add and Paste SMS must always work.

## 6. Data model (Google Sheet tabs)

Every row has `id` (short random string), `createdAt`, `updatedAt` (ISO, Cairo time) and
`deleted` (soft delete). Lists/JSON go in a single cell as JSON text.

| Tab | Columns (besides the common ones) |
|---|---|
| Config | key, value — `herName` (Menna), `herNickname` (Manmony, used in greetings), `farisName`, `startDate`, `photosFolderId` |
| Sessions | tokenHash, user, deviceLabel, lastSeenAt |
| Notes | author, type (note/memory), text, sticker (emoji), photoId, memoryDate, pinned, reactions (JSON), replies (JSON) |
| Dates | title, date, emoji, repeatsYearly, kind (anniversary/countdown/birthday) |
| Letters | author, title, unlockType (date/anytime), unlockDate, body, openedAt |
| Moods | user, date, mood, note |
| Arrows | user, date, count (arrows that day; one row per person per day) |
| Categories | name, emoji, color, sortOrder, system (bool), archived |
| Budgets | month (YYYY-MM), categoryId, limit |
| Income | month, amount, source, note, transactionId |
| Transactions | dedupeKey, source (sms/manual/paste/split), kind, direction, amount, date, time, merchant, counterparty, counterpartyDisplay, categoryId, note, cardLast4, reference, balanceAfter, hiddenFee, maybeCash, needsReview, parentId (for cash splits), reactions, comments, raw |
| Rules | field (merchant/counterparty), pattern, categoryId, createdBy |
| BalanceChecks | date, actualBalance, lastKnownBalance, difference |
| Unparsed | receivedAt, raw, resolved |
| Books | title, author, coverUrl, totalPages, currentPage, shelf, startedAt, finishedAt, rating, reflection, reactions, comments |
| ReadingSessions | bookId, date, minutes, fromPage, toPage, note |
| BookNotes | bookId, page, kind (quote/note), text |
| Shows | tvmazeId, title, posterUrl, status, rating, kind (empty = series, `movie`; a movie's status is want/finished) |
| Episodes | showId, season, number, title, airdate, watchedAt |
| Reflections | showId, scope (episode/season/show), season, number, text, rating, emoji, reactions, comments |
| Todos | text, list, due, priority, done, doneAt |

## 7. API (single `doPost` router)

Request body (sent as `Content-Type: text/plain` to avoid a CORS preflight):
`{ "action": "...", "token": "...", ...params }` → response `{ ok, data | error }`.

- `login {user, pin}` → `{token}`
- `sync {since}` → every row changed since the timestamp, all tabs the user may read
  (letters filtered by unlock rule). The front end keeps a local copy in IndexedDB.
- `upsert {table, row}` / `remove {table, id}` — generic, with a per-table permission check
  (Faris is read-only on Money, Read, Watch, To-do except reactions and comments).
- `uploadPhoto {base64, mime}` → `{photoId}`; `photo {photoId}` → base64 (cached client-side)
- `openLetter {id}`, `react {table, id, emoji}`, `comment {table, id, text}`
- `splitCash {transactionId, parts:[{categoryId, amount, note}]}`
- `searchBooks {q}`, `searchShows {q}`, `importShow {tvmazeId}`, `searchMovies {q}`
- `pasteSms {text}` (her token) and `sms {text, receivedAt}` (SMS_TOKEN)
- `notify {to, kind, message}` (thinking-of-you button)

## 8. Look and feel

- Apple's structure in our pink: blush background, white cards and grouped lists, rose only for the
  main action, the current tab and streaks. The iPhone's own font, its rounded version for titles
  and numbers, text that follows the phone's text size, a floating glass tab bar, and sheets that
  are dragged down to close. No dark mode (Faris's choice, Dec 2026).
- Bottom tab bar: Home · Us · Money · Read · Watch · To-do (Faris: To-do sits under "Her").
- Small delights: heart burst on reactions, avatar animations on mood change, confetti on
  milestones and finished books.
- **Avatars:** cartoon SVG characters of both of them, drawn from photos, in 7 mood
  expressions. Final art is in `frontend/src/assets/avatars/` as `faris-<mood>.svg` and `menna-<mood>.svg` (moods: happy, loved, excited, tired, stressed, sad, sick; viewBox 200×240).

## 9. Build order

| Phase | Deliverable | Done when |
|---|---|---|
| 0 | Repo, Sheet + Drive folder, Apps Script via clasp, PWA shell on GitHub Pages, PIN login | Both phones have the icon and can log in |
| 1 | Us board (notes, memories, reactions), days counter, moods | They leave notes for each other daily |
| 2 | To-do | — |
| 3 | Money: categories, budgets, manual add, month overview, Faris's read-only view | She can budget a month by hand |
| 4 | SMS pipeline, Shortcut on her phone, review inbox, cash splits, fees, rules, Paste SMS | A real purchase appears within a minute |
| 5 | Reading tracker, then TV tracker | — |
| 6 | Countdowns and open-when letters | A locked letter can't be read early |
| 7 | Web push notifications, final avatars, animations, polish | — |

## 10. Open decisions (defaults in brackets)

- UI language: [English, all strings in one file so Arabic/RTL can be added later].
- App name and icon: Cupid; a golden-haired Cupid with his bow on raspberry pink, drawn like The Match and
  Lock-in icons (thick dark outline, flat colours, shiny eyes). `frontend/public/icons/favicon.svg`, then
  `npm run icons`; the one on the Home card is `frontend/src/assets/cupid.svg` (his arrow: `arrow.svg`).
- Notifications: [phase 7, web push].
