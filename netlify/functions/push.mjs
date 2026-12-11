// GET  /api/push  -> { publicKey }   (also tells the app that reminders are available)
// POST /api/push  { action: 'subscribe', subscription, hour, tz, code? }
//                 { action: 'unsubscribe', endpoint }
//                 { action: 'test', endpoint }
import { store, SUBS } from '../lib/store.mjs';
import { vapidKeys, subscriptionKey, getSubscription, sendPush } from '../lib/push.mjs';
import { CODE_RE, normalizeCode, isValidTimeZone, json, dayNumber, localParts, DAYS } from '../lib/state.mjs';
import { reminderPayload } from '../lib/reminders.mjs';

export default async (req) => {
  if (req.method === 'GET') return json({ publicKey: (await vapidKeys()).publicKey });
  if (req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON.' }, 400); }
  const subs = store(SUBS);

  if (body.action === 'subscribe') {
    const sub = body.subscription;
    const hour = Number(body.hour);
    if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth)
      return json({ error: 'Invalid subscription.' }, 400);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return json({ error: 'Invalid hour.' }, 400);
    if (!isValidTimeZone(body.tz)) return json({ error: 'Invalid time zone.' }, 400);
    const code = body.code ? normalizeCode(body.code) : null;
    const existing = await getSubscription(sub.endpoint);
    const rec = {
      subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
      hour, tz: body.tz, code: code && CODE_RE.test(code) ? code : null,
      // Changing the time shouldn't resend a reminder already delivered today.
      lastSent: existing ? existing.lastSent : null
    };
    await subs.setJSON(subscriptionKey(sub.endpoint), rec);
    return json({ ok: true, hour, tz: rec.tz });
  }

  if (body.action === 'unsubscribe') {
    if (typeof body.endpoint !== 'string') return json({ error: 'Missing endpoint.' }, 400);
    await subs.delete(subscriptionKey(body.endpoint));
    return json({ ok: true });
  }

  if (body.action === 'test') {
    const rec = typeof body.endpoint === 'string' && await getSubscription(body.endpoint);
    if (!rec) return json({ error: 'Reminder not found. Turn reminders off and on again.' }, 404);
    const t = localParts(new Date(), rec.tz);
    const day = Math.min(Math.max(dayNumber(t.y, t.m, t.d), 1), DAYS);
    const outcome = await sendPush(rec, { ...reminderPayload(day), title: `Test · ${reminderPayload(day).title}` });
    return outcome === 'sent' ? json({ ok: true }) : json({ error: 'This device’s subscription has expired. Turn reminders on again.' }, 410);
  }

  return json({ error: 'Unknown action.' }, 400);
};

export const config = { path: '/api/push' };
