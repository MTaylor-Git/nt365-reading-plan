# NT365 Reading Plan

**New Testament 365-Day Reading Plan**: a single-file HTML app with no build step. It installs as an iPhone home-screen
app and works offline. Optional Netlify Functions add cross-device sync and a daily reminder.

- App: `site/index.html` (moved here from `NT365-Reading-Plan.html`; Netlify redirects the old URL to `/`).
- Home-screen app files: `site/manifest.webmanifest`, `site/sw.js`, `site/icons/`.
- Sync and reminders: `netlify/functions/` and `netlify/lib/`, which store data in Netlify Blobs.
- Progress is stored in `localStorage`, and is also synced when a sync code is set up.
- Standalone project (not part of "The Faithful Leader" notebook).

## Plan structure
- Dates: July 1, 2026 to June 30, 2027 (Day 185 = Jan 1, 2027).
- Two readings per day, 365 unique passages per track, all in biblical order:
  - **Gospel track:** Matthew, Mark, Luke, John. 351 natural pericope sections, with the
    14 largest split at their midpoints to reach 365. About 10.4 verses/day.
  - **Other track:** Acts through Revelation. 1,147 fine-grained sections greedy-packed
    by cumulative verse count into 365 days. About 11.4 verses/day.
- Day 1: Matthew 1:1-8 + Acts 1:1-14. Day 365: John 21:20-25 + Revelation 22:11-21.
- Each day has a Context note and a "Leadership Application" note for both readings.

## Code layout
- Data is embedded in the HTML as `const PLAN=[...]`. Keys per day:
  `d`, `dt` (date text), `gr`, `gv` (gospel ref/verses), `gc`, `ga` (gospel context/application),
  `or`, `ov`, `oc`, `oa` (other track equivalents).
- `const START=new Date(2026,6,1)` builds the date objects and `month` field.
  The `dt` strings are baked into the JSON, so changing the start date means changing both.
- localStorage keys:
  - `nt365v2`: `{"g":[days],"o":[days],"ts":{"g:12":ms}}`, each track's completed readings. This is the source of truth.
    `ts` records when each reading was last changed, so sync can merge per reading, last change wins.
  - `nt365v1`: days where both readings are done. Still written so older copies of the app keep working,
    and read once on first load to migrate existing progress (a v1 day counts as both readings done).
  - `nt365v1_page`: last page viewed.
  - `nt365_sync_code`: this device's sync code, if sync is on.
  - `nt365_reminder`: `{"hour":7,"endpoint":"..."}` when the daily reminder is on.
- `PAGE_SIZE` = 14 days per page, grouped into week blocks.

## Features
- **Today banner**: shows today's day number and readings, and whether you are on track, ahead or behind.
  When behind, it suggests how many extra days to read alongside today's to catch up, and offers
  "Go to today", "First unread" and "Mark Days 1–N read", which checks off everything before today.
  Today's card carries a "Today" tag.
- **Passage links**: each reading pill and each card's "Read" button opens the passage in Bible Gateway (NIV).
- **Home-screen app**: manifest, icons, full-screen display with safe-area padding, and a service worker
  that caches the app so it opens with no connection. `?day=N` opens that day (reminders use this link).
- **Sync & reminders** (only when deployed with the functions; see below):
  - Sync: "Turn on sync" creates a code like `ABCD-EFGH-JKMN`, and other devices join with "Use a code".
    Changes sync shortly after each tap, and again when the app is reopened or comes back online.
  - Daily reminder: a push notification at the hour you choose, listing that day's two readings. It is
    skipped when both are already done, if sync is on. On iPhone this needs iOS 16.4 or later and the app
    added to the Home Screen; the panel explains this when it's opened in Safari.
- Tap the circle to mark both of a day's readings complete. It shows half-filled when only one is done.
- Open a card and use "Mark read" to complete the Gospel or Epistles reading on its own.
- Stats row and 3 progress bars: Overall (all 730 readings), Gospels and Epistles (each track's own progress).
- Search, plus filters for month, status (done/pending) and track (Gospel/Epistles). With a track
  selected, cards show only that reading, and status, search and the day circle follow that track.
- Month jump buttons and expandable cards (Context + Leadership Application).
- Export CSV (backup) and Import CSV (restore), plus toast messages. Export includes Gospel Completed,
  Other Completed and Completed columns. Import reads columns by header name with a proper CSV parser,
  and still accepts older exports that only have Completed.
- On load, it jumps to the page holding the first unchecked day and scrolls that card to
  center. This overrides the saved page (`nt365v1_page`) when any day is unchecked. If all
  365 are complete, it opens on the saved page.

## Design
Navy `#1B2A3A` header, gold `#C9A84C` accents, cream `#F7F4EF` background.
Gospel pills blue (`#EAF0F8` / `#1B3A6E`), other pills green (`#EAF2EA` / `#1A4A2A`).
Georgia body, system-ui labels, mobile-first. Tabler icons (MIT) are inlined as SVG paths, so the app works offline.

## Resolved issues
1. Gospels and Epistles progress bars now track each reading separately.
2. Every day has its own Context and Leadership Application note for both readings: 365 unique notes
   per field. The original notes were matched by book and chapter, so the Gospel track had only 89
   distinct notes and the other track 154.
3. Import CSV uses an RFC 4180 parser and finds columns by header.
4. Icons are inline SVG; there is no CDN dependency.

## Deploying
**Static only (Netlify Drop):** drag the `site/` folder onto Netlify Drop. Everything works except sync and
reminders. The panel says "This copy can’t reach it".

**With sync and reminders:** connect this GitHub repo to a Netlify site (Site configuration → Build & deploy →
Link repository). `netlify.toml` sets the publish folder (`site`) and the functions folder; no build command is
needed. Netlify Blobs needs no setup. The push (VAPID) keys are generated on first use and stored in Blobs.
- Link the repo to the **same site** you use now. `localStorage` belongs to the site's address, so a new
  address starts with empty progress. If the address must change, Export CSV first and import it on the new site.
- `reminders` runs hourly, sends to subscriptions whose chosen hour has arrived in their own time zone, and
  sends at most once per day. Expired subscriptions are removed.
- Anyone with a sync code can read and change that progress. Codes are random (12 characters, ~59 bits);
  don't share one publicly.

API: `POST /api/sync` `{code?, state}` → `{code, state}` (create or merge); `GET /api/push` → `{publicKey}`;
`POST /api/push` `{action: subscribe|unsubscribe|test, ...}`.

## Development
```bash
npm install
```
```bash
npm test
```
```bash
node tests/e2e.mjs
```
- `npm test`: unit tests for the functions (in-memory Blobs and push sender).
- `tests/e2e.mjs`: Playwright end-to-end run against a local server calling the real function handlers,
  with the clock set to Dec 11, 2026.
- After editing `PLAN`, run `npm run refs` to regenerate `netlify/lib/plan-refs.mjs` (used for reminder text).
- Bump `VERSION` in `site/sw.js` when you want installed copies to drop their old cache.

## Known limitations
- Without the functions, progress lives only in localStorage on one device; Export CSV is the backup.
- iPhone reminders need iOS 16.4+ and the home-screen app. Notifications must be allowed for it.

## Possible next steps
- Private reflection notes per day.
- Companion OT plan in the same format.
