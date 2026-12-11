// Builds the reminder calendars: one .ics file per reminder time, each with 365 daily events that
// list that day's two readings and carry an alert. Run by the GitHub Pages workflow before deploying.
//   node scripts/build-calendars.mjs [outDir]     (default: site/calendar)
// SITE_URL sets the app address used in each event's link.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const HOURS = Array.from({ length: 17 }, (_, i) => i + 5); // 5 AM through 9 PM
export const DEFAULT_SITE_URL = 'https://mtaylor-git.github.io/nt365-reading-plan/';

export function loadPlan() {
  const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const line = html.split('\n').find(l => l.startsWith('const PLAN='));
  const plan = JSON.parse(line.slice('const PLAN='.length).replace(/;\s*$/, ''));
  if (plan.length !== 365) throw new Error(`expected 365 days, found ${plan.length}`);
  return plan;
}

export const fileName = hour => `nt365-${String(hour).padStart(2, '0')}00.ics`;

// RFC 5545 text escaping and line folding (75 octets, without splitting a UTF-8 character).
const esc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const pad = n => String(n).padStart(2, '0');
// Plan day d is Jul 1 2026 + (d - 1) days. Dates are computed in UTC so no time zone shifts them.
function ymd(d) {
  const t = new Date(Date.UTC(2026, 6, 1) + (d - 1) * 864e5);
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`;
}

export function buildCalendar(plan, hour, siteUrl = DEFAULT_SITE_URL) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NT365 Reading Plan//Reminders//EN', 'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH', 'X-WR-CALNAME:NT365 Reading Plan'
  ];
  for (const e of plan) {
    const url = `${siteUrl}?day=${e.d}`;
    const summary = `NT365 Day ${e.d}: ${e.gr} · ${e.or}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:nt365-day-${e.d}@nt365-reading-plan`,
      'DTSTAMP:20260601T000000Z',
      // Floating time (no time zone): the alert goes off at this clock time wherever the phone is.
      `DTSTART:${ymd(e.d)}T${pad(hour)}0000`,
      'DURATION:PT15M',
      `SUMMARY:${esc(summary)}`,
      `DESCRIPTION:${esc(`Gospel: ${e.gr}\nEpistles: ${e.or}\n\nOpen in the app: ${url}`)}`,
      `URL:${url}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(summary)}`, 'TRIGGER:PT0S', 'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2] || fileURLToPath(new URL('../site/calendar/', import.meta.url));
  const siteUrl = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/?$/, '/');
  const plan = loadPlan();
  mkdirSync(outDir, { recursive: true });
  for (const h of HOURS) writeFileSync(`${outDir.replace(/\/$/, '')}/${fileName(h)}`, buildCalendar(plan, h, siteUrl));
  console.log(`Wrote ${HOURS.length} calendars to ${outDir} (links to ${siteUrl}).`);
}
