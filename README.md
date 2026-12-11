# NT365 Reading Plan

**New Testament 365-Day Reading Plan**: a single-file HTML app with no build step, published with GitHub Pages at
**https://mtaylor-git.github.io/nt365-reading-plan/**. It installs as an iPhone home-screen app and works offline.
GitHub is the only service it uses: Pages hosts it, an optional private Gist syncs progress between devices, and
the daily reminder is a calendar file.

- App: `site/index.html`. Home-screen app files: `site/manifest.webmanifest`, `site/sw.js`, `site/icons/`.
- `scripts/build-calendars.mjs` builds the reminder calendars (`site/calendar/*.ics`) during each deploy.
- `.github/workflows/pages.yml` runs the tests on every push and pull request, and deploys `main` to Pages.
- Progress is stored in `localStorage`, and also in your private gist if sync is on.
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
  - `nt365_gist_sync`: `{"token":"...","id":"..."}` when sync is on: this device's GitHub token and the gist's id.
  - `nt365_reminder_hour`: the reminder time last picked (5–21).
- `PAGE_SIZE` = 14 days per page, grouped into week blocks.

## Features
- **Today banner**: shows today's day number and readings, and whether you are on track, ahead or behind.
  When behind, it suggests how many extra days to read alongside today's to catch up, and offers
  "Go to today", "First unread" and "Mark Days 1–N read", which checks off everything before today.
  Today's card carries a "Today" tag.
- **Passage links**: each reading pill and each card's "Read" button opens the passage in Bible Gateway (NIV).
- **Home-screen app**: manifest, icons, full-screen display with safe-area padding, and a service worker
  that caches the app so it opens with no connection. `?day=N` opens that day (reminders use this link).
- **Sync across devices**: progress is saved to one secret gist, `nt365-progress.json`, in your GitHub account.
  Each device connects once with a classic GitHub token that has only the `gist` scope (the panel links to a
  pre-filled token page). The app finds the existing gist or creates it. Changes sync shortly after each tap,
  and again when the app is reopened or comes back online. When devices disagree, the newer change to each
  reading wins. With sync off, the app sends nothing to GitHub.
- **Daily reminder**: pick a time (5 AM–9 PM) and tap Add to Calendar. That opens `calendar/nt365-HH00.ics`:
  365 events, one per day at that time, each with an alert listing the day's two readings and a link that
  opens that day in the app. On iPhone, tap Add All. To change the time, delete those events (easiest if
  they were added to their own "NT365" calendar) and add the new file. Times are "floating", so the alert
  follows the phone's local time.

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
Every push to `main` runs the tests and publishes `site/` to GitHub Pages (Settings → Pages → Source: GitHub
Actions). The workflow builds the calendars with the site's address, so their links point to the live app.
Bump `VERSION` in `site/sw.js` when you want installed copies to drop their old cache.

`localStorage` belongs to the site's address. When moving the app to a new address (as from Netlify to
GitHub Pages), Export CSV on the old site and Import CSV on the new one, or use "Mark Days 1–N read".
After that, sync keeps devices in step.

## Development
```bash
npm test
```
```bash
node tests/e2e.mjs
```
- `npm test`: checks the calendar files (dates, times, text, iCalendar format). No dependencies to install.
- `tests/e2e.mjs`: Playwright end-to-end run, with the app served from a sub-path like Pages and the
  GitHub Gist API faked in memory, and the clock set to Dec 11, 2026.
- `npm run calendars` builds `site/calendar/` locally (ignored by git).

## Known limitations
- The calendar reminder doesn't know what you've read: it alerts every day, even when you're ahead.
- A sync token is stored in the browser's `localStorage` on each device. Anyone who gets it can read and
  change your gists, so revoke it on GitHub (Settings → Developer settings → Tokens) if a device is lost.
- If two devices change the same reading at nearly the same moment, the gist keeps the later save.

## Possible next steps
- Private reflection notes per day.
- Companion OT plan in the same format.
