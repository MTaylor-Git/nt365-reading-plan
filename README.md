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
- localStorage keys: `nt365v1` (completed days) and `nt365v1_page` (last page viewed).
- `PAGE_SIZE` = 14 days per page, grouped into week blocks.

## Features
- Tap the circle to mark a day complete.
- Stats row and 3 progress bars (Overall / Gospels / Epistles).
- Search, plus filters for month, status (done/pending) and track (Gospel/Epistles).
- Month jump buttons and expandable cards (Context + Leadership Application).
- Export CSV (backup) and Import CSV (restore), plus toast messages.
- On load, it jumps to the page holding the first unchecked day and scrolls that card to
  center. This overrides the saved page (`nt365v1_page`) when any day is unchecked. If all
  365 are complete, it opens on the saved page.

## Design
Navy `#1B2A3A` header, gold `#C9A84C` accents, cream `#F7F4EF` background.
Gospel pills blue (`#EAF0F8` / `#1B3A6E`), other pills green (`#EAF2EA` / `#1A4A2A`).
Georgia body, system-ui labels, mobile-first, Tabler icons via CDN.

## Known issues
1. Gospels and Epistles progress bars both equal overall % (same day completes both).
   They don't track separate progress.
2. Context/application text was originally matched by book+chapter lookup, so several
   days in the same chapter may share identical or near-identical notes. Audit and rewrite.
3. Import CSV parses with a naive `split(',')`, which only works because "Completed" is the
   last column. Use a proper CSV parser.
4. Progress lives only in localStorage (single device/browser). No cloud sync; Export CSV is the backup.
5. Tabler icons load from a CDN, so icons won't render offline unless the CSS/font is inlined.

## Possible next steps
- Fix the issues above.
- Optional cross-device sync (e.g. Supabase) or a progress export code.
- Companion OT plan in the same format.
