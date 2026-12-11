import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { buildCalendar, loadPlan, HOURS, fileName } from '../scripts/build-calendars.mjs';

const plan = loadPlan();
const unfold = s => s.replace(/\r\n /g, '');

test('one calendar per hour, 5 AM to 9 PM', () => {
  const dir = mkdtempSync(tmpdir() + '/nt365-cal-');
  execFileSync(process.execPath, [new URL('../scripts/build-calendars.mjs', import.meta.url).pathname, dir]);
  assert.deepEqual(readdirSync(dir).sort(), HOURS.map(fileName).sort());
  assert.equal(HOURS[0], 5); assert.equal(HOURS.at(-1), 21);
});

test('365 events on the right dates, each with an alert at the chosen time', () => {
  const ics = buildCalendar(plan, 7);
  const text = unfold(ics);
  assert.equal(text.match(/BEGIN:VEVENT/g).length, 365);
  assert.equal(text.match(/TRIGGER:PT0S/g).length, 365);
  assert.match(text, /UID:nt365-day-1@[^\r]*\r\nDTSTAMP:\d+T\d+Z\r\nDTSTART:20260701T070000\r\n/);
  assert.match(text, /DTSTART:20261211T070000\r\nDURATION:PT15M\r\nSUMMARY:NT365 Day 164: Luke 1:13–25 · 1 Corinthians 16:17–24\\; 2 Corinthians 1:1–2\r\n/);
  assert.match(text, /DTSTART:20270101T070000\r\n[^]*?SUMMARY:NT365 Day 185:/);
  assert.match(text, /DTSTART:20270630T070000\r\n[^]*?SUMMARY:NT365 Day 365: John 21:20–25/);
  assert.match(text, /URL:https:\/\/mtaylor-git\.github\.io\/nt365-reading-plan\/\?day=164\r\n/);
  assert.match(unfold(buildCalendar(plan, 21)), /DTSTART:20261211T210000\r\n/);
});

test('valid iCalendar framing: CRLF line endings, lines folded at 75 octets', () => {
  const ics = buildCalendar(plan, 6);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'every line ends in CRLF');
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.equal(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(ics)), ics, 'folding never splits a character');
});
