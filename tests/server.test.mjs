import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakes, post, sub } from './helpers.mjs';
const fakes = installFakes();
const { mergeStates, validateState, dayNumber, normalizeCode, CODE_RE } = await import('../netlify/lib/state.mjs');
const sync = (await import('../netlify/functions/sync.mjs')).default;
const push = (await import('../netlify/functions/push.mjs')).default;
const { runReminders } = await import('../netlify/lib/reminders.mjs');

test('day numbers match the plan calendar', () => {
  assert.equal(dayNumber(2026, 7, 1), 1);
  assert.equal(dayNumber(2026, 12, 10), 163);
  assert.equal(dayNumber(2027, 1, 1), 185);
  assert.equal(dayNumber(2027, 6, 30), 365);
});

test('merge: newer change wins per reading; untimed progress is unioned', () => {
  const a = { g: [1, 2, 3], o: [1], ts: { 'g:3': 100 } };
  const b = { g: [1, 4], o: [1, 2], ts: { 'g:3': 200, 'o:2': 50 } };
  const m = mergeStates(a, b);
  assert.deepEqual(m.g, [1, 2, 4]);          // g:3 was unmarked later on b
  assert.deepEqual(m.o, [1, 2]);
  assert.equal(m.ts['g:3'], 200);
});

test('validateState drops bad values', () => {
  assert.equal(validateState({ g: 'x', o: [] }), null);
  assert.deepEqual(validateState({ g: [3, 3, 0, 366, 1.5, 2], o: [], ts: { 'g:2': 5, 'x:1': 1, 'g:400': 1 } }), { g: [2, 3], o: [], ts: { 'g:2': 5 } });
});

test('sync: create a code, then merge from a second device', async () => {
  let r = await sync(post('https://x/api/sync', { state: { g: [1, 2], o: [1], ts: {} } }));
  assert.equal(r.status, 200);
  const { code } = await r.json();
  assert.match(code, CODE_RE);
  r = await sync(post('https://x/api/sync', { code: code.toLowerCase().replace(/-/g, ' '), state: { g: [], o: [2], ts: { 'g:2': 10, 'o:2': 10 } } }));
  const out = await r.json();
  assert.deepEqual(out.state.g, [1]);
  assert.deepEqual(out.state.o, [1, 2]);
  r = await sync(post('https://x/api/sync', { code: 'AAAA-BBBB-CCCC', state: { g: [], o: [], ts: {} } }));
  assert.equal(r.status, 404);
  assert.equal(normalizeCode('abcd efgh jkmn'), 'ABCD-EFGH-JKMN');
});

test('push: public key, subscribe validation, test send, unsubscribe', async () => {
  const key = (await (await push(new Request('https://x/api/push'))).json()).publicKey;
  assert.ok(key.length > 40);
  const again = (await (await push(new Request('https://x/api/push'))).json()).publicKey;
  assert.equal(again, key, 'VAPID keys are created once and reused');
  assert.equal((await push(post('https://x/api/push', { action: 'subscribe', subscription: sub(1), hour: 25, tz: 'America/Chicago' }))).status, 400);
  assert.equal((await push(post('https://x/api/push', { action: 'subscribe', subscription: sub(1), hour: 6, tz: 'Not/AZone' }))).status, 400);
  assert.equal((await push(post('https://x/api/push', { action: 'subscribe', subscription: sub(1), hour: 6, tz: 'America/Chicago' }))).status, 200);
  assert.equal((await push(post('https://x/api/push', { action: 'test', endpoint: sub(1).endpoint }))).status, 200);
  assert.equal(fakes.sent.at(-1).payload.title.startsWith('Test · Day'), true);
  await push(post('https://x/api/push', { action: 'unsubscribe', endpoint: sub(1).endpoint }));
  assert.equal((await push(post('https://x/api/push', { action: 'test', endpoint: sub(1).endpoint }))).status, 404);
});

test('reminders: right local hour, once a day, skip done days, drop expired', async () => {
  fakes.sent.length = 0;
  // Device 2: 6 AM Chicago, syncing with a code where Day 164 is fully done.
  const created = await (await sync(post('https://x/api/sync', { state: { g: [164], o: [164], ts: {} } }))).json();
  await push(post('https://x/api/push', { action: 'subscribe', subscription: sub(2), hour: 6, tz: 'America/Chicago', code: created.code }));
  // Device 3: 6 AM Chicago, no sync. Device 4: 6 AM London. Device 5: expired subscription.
  await push(post('https://x/api/push', { action: 'subscribe', subscription: sub(3), hour: 6, tz: 'America/Chicago' }));
  await push(post('https://x/api/push', { action: 'subscribe', subscription: sub(4), hour: 6, tz: 'Europe/London' }));
  await push(post('https://x/api/push', { action: 'subscribe', subscription: sub(5), hour: 6, tz: 'America/Chicago' }));
  fakes.gone.add(sub(5).endpoint);

  // 12:00 UTC on Dec 11, 2026 = 6 AM in Chicago, noon in London.
  let r = await runReminders(new Date('2026-12-11T12:00:00Z'));
  assert.deepEqual(fakes.sent.map(s => s.endpoint), [sub(3).endpoint]);
  assert.equal(fakes.sent[0].payload.title, "Day 164 · Today's readings");
  assert.equal(fakes.sent[0].payload.body, 'Luke 1:13–25\n1 Corinthians 16:17–24; 2 Corinthians 1:1–2');
  assert.equal(fakes.sent[0].payload.url, './?day=164');
  assert.equal(r.skippedDone, 1);
  assert.equal(r.gone, 1);

  // Running again in the same hour sends nothing new; the expired subscription is gone.
  r = await runReminders(new Date('2026-12-11T12:30:00Z'));
  assert.equal(fakes.sent.length, 1);
  assert.equal(r.checked, 3);

  // Next day at 6 AM Chicago, device 3 gets Day 165.
  await runReminders(new Date('2026-12-12T12:00:00Z'));
  assert.equal(fakes.sent.at(-1).payload.title, "Day 165 · Today's readings");

  // After the plan ends, no reminders.
  const before = fakes.sent.length;
  await runReminders(new Date('2027-07-01T11:00:00Z'));
  assert.equal(fakes.sent.length, before);
});
