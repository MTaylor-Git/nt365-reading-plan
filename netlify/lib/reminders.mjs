// Sends each subscriber's daily reminder when their chosen local hour arrives.
// Runs hourly; a subscription gets at most one reminder per local calendar day.
import { store, SUBS, SYNC } from './store.mjs';
import { sendPush } from './push.mjs';
import { dayNumber, localParts, DAYS } from './state.mjs';
import refs from './plan-refs.mjs';

export function reminderPayload(day) {
  const [gospel, other] = refs[day - 1];
  return { title: `Day ${day} · Today's readings`, body: `${gospel}\n${other}`, url: `./?day=${day}`, tag: `nt365-day-${day}` };
}

export async function runReminders(now = new Date()) {
  const subs = store(SUBS), sync = store(SYNC);
  const { blobs } = await subs.list();
  const result = { checked: 0, sent: 0, skippedDone: 0, gone: 0, errors: 0 };
  for (const { key } of blobs) {
    const rec = await subs.get(key, { type: 'json' });
    if (!rec) continue;
    result.checked++;
    const t = localParts(now, rec.tz);
    const today = `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
    if (t.hour !== rec.hour || rec.lastSent === today) continue;
    const day = dayNumber(t.y, t.m, t.d);
    rec.lastSent = today;
    if (day < 1 || day > DAYS) { await subs.setJSON(key, rec); continue; }
    // If this device syncs, skip the reminder when both of today's readings are already done.
    if (rec.code) {
      const state = await sync.get(rec.code, { type: 'json' });
      if (state && state.g.includes(day) && state.o.includes(day)) {
        result.skippedDone++;
        await subs.setJSON(key, rec);
        continue;
      }
    }
    try {
      const outcome = await sendPush(rec, reminderPayload(day));
      if (outcome === 'gone') { result.gone++; continue; }
      result.sent++;
      await subs.setJSON(key, rec);
    } catch (err) {
      result.errors++;
      console.error('Reminder failed', err && (err.statusCode || err.message));
    }
  }
  return result;
}
