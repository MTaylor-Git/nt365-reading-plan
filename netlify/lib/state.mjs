// Shared progress-state helpers for the sync and reminder functions.
// A state is { g: [days], o: [days], ts: { "g:12": ms, "o:12": ms } }:
// g/o are the completed Gospel and Epistles readings, ts records when each reading last changed.
// The browser app has a copy of mergeStates(); keep the two in step.
import { randomInt } from 'node:crypto';

export const DAYS = 365;
export const PLAN_START = { y: 2026, m: 7, d: 1 }; // July 1, 2026 is Day 1

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
export const CODE_RE = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

export function newCode() {
  const part = () => Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  return `${part()}-${part()}-${part()}`;
}

export function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})(.{4})$/, '$1-$2-$3');
}

export function emptyState() { return { g: [], o: [], ts: {} }; }

// Returns a clean state, or null if the input is not a valid state.
export function validateState(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.g) || !Array.isArray(s.o)) return null;
  const days = a => [...new Set(a.filter(d => Number.isInteger(d) && d >= 1 && d <= DAYS))].sort((x, y) => x - y);
  const ts = {};
  if (s.ts && typeof s.ts === 'object') {
    for (const [k, v] of Object.entries(s.ts)) {
      if (/^[go]:([1-9]\d{0,2})$/.test(k) && +k.slice(2) <= DAYS && Number.isFinite(v) && v >= 0) ts[k] = Math.floor(v);
    }
  }
  return { g: days(s.g), o: days(s.o), ts };
}

// Last-write-wins per reading. When neither side has a newer change (both 0, e.g. progress from
// before sync existed), a reading counts as done if either side has it done.
export function mergeStates(a, b) {
  const out = emptyState();
  for (const t of ['g', 'o']) {
    const A = new Set(a[t]), B = new Set(b[t]);
    for (let d = 1; d <= DAYS; d++) {
      const k = `${t}:${d}`, ta = a.ts[k] || 0, tb = b.ts[k] || 0;
      const done = ta > tb ? A.has(d) : tb > ta ? B.has(d) : (A.has(d) || B.has(d));
      if (done) out[t].push(d);
      if (ta || tb) out.ts[k] = Math.max(ta, tb);
    }
  }
  return out;
}

// Plan day for a calendar date (1-based; may be < 1 or > 365 outside the plan).
export function dayNumber(y, m, d) {
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(PLAN_START.y, PLAN_START.m - 1, PLAN_START.d)) / 86400000) + 1;
}

// { y, m, d, hour } of `date` in an IANA time zone.
export function localParts(date, timeZone) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(date).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hour: +p.hour % 24 };
}

export function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
