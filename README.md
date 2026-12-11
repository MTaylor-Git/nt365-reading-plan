# NT365 Reading Plan

Single-file HTML app (no build step, no backend): **New Testament 365-Day Reading Plan**.

- File: `NT365-Reading-Plan.html`
- Used on iPhone as a Safari "Add to Home Screen" app, hosted as a static file (Netlify Drop).
- Progress is stored in `localStorage`.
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
  - `nt365v2`: `{"g":[days],"o":[days]}`, each track's completed readings. This is the source of truth.
  - `nt365v1`: days where both readings are done. Still written so older copies of the app keep working,
    and read once on first load to migrate existing progress (a v1 day counts as both readings done).
  - `nt365v1_page`: last page viewed.
- `PAGE_SIZE` = 14 days per page, grouped into week blocks.

## Features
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

## Known limitations
- Progress lives only in localStorage (single device/browser). No cloud sync; Export CSV is the backup.

## Possible next steps
- Optional cross-device sync (e.g. Supabase) or a progress export code.
- Companion OT plan in the same format.
