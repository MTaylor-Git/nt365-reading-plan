// End-to-end check of the app in Chromium, with the real sync and push functions running in memory.
// Run with: node tests/e2e.mjs   (needs Playwright with Chromium available to `require('playwright')`)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { installFakes, sub } from './helpers.mjs';

const fakes = installFakes();
const sync = (await import('../netlify/functions/sync.mjs')).default;
const push = (await import('../netlify/functions/push.mjs')).default;
const { chromium } = createRequire(import.meta.url)('playwright');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/sync' || url.pathname === '/api/push') {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await (url.pathname === '/api/sync' ? sync : push)(new Request(url, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }));
    res.writeHead(r.status, { 'content-type': 'application/json' }); res.end(await r.text()); return;
  }
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  try {
    const body = await readFile(new URL('../site' + path, import.meta.url));
    res.writeHead(200, { 'content-type': types[path.slice(path.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const errors = [];
async function newPage(opts = {}) {
  const ctx = await browser.newContext({ timezoneId: 'America/Chicago', viewport: { width: 390, height: 844 }, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.setFixedTime(new Date('2026-12-11T10:00:00-06:00'));
  return { ctx, page };
}
const banner = p => p.locator('#todayBanner').innerText();
const ok = msg => console.log('  ✓ ' + msg);

try {
  // ---- Today banner, catch-up, today's card ----
  let { ctx, page } = await newPage();
  await page.goto(base);
  let b = await banner(page);
  assert.match(b, /Day 164: Luke 1:13–25/);
  assert.match(b, /163 days behind/);
  ok('banner shows Day 164 and 163 days behind on a fresh install');
  await page.getByRole('button', { name: 'Mark Days 1–163 read' }).click();
  b = await banner(page);
  assert.match(b, /On track/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.nt365v2).g.length), 163);
  ok('"Mark Days 1–163 read" checks off exactly days 1–163');
  await page.getByRole('button', { name: 'Go to today' }).click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#card-164.today .today-tag').count(), 1);
  assert.equal(await page.locator('#card-164 .card-detail.open').count(), 1);
  ok("Go to today opens Day 164's card, tagged Today");
  await page.locator('#card-164 .complete-btn').click();
  assert.match(await banner(page), /Today's readings are done/);
  ok('banner updates when today is finished');

  // ---- Passage links ----
  await page.goto(base + '?day=12');
  const hrefs = await page.locator('#card-12 .pill-link').evaluateAll(a => a.map(x => x.href));
  assert.deepEqual(hrefs, [
    'https://www.biblegateway.com/passage/?search=Matthew%205%3A13-20&version=NIV',
    'https://www.biblegateway.com/passage/?search=Acts%204%3A32-37%3B%20Acts%205%3A1-11&version=NIV'
  ]);
  assert.equal(await page.locator('#card-12 .card-detail.open').count(), 1, '?day= opens that day');
  assert.equal(new URL(page.url()).search, '', '?day= is removed from the address');
  ok('reminder links (?day=N) open that day; passage links point to Bible Gateway NIV');

  // ---- Offline (service worker) ----
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await ctx.setOffline(true);
  await page.reload();
  assert.match(await page.title(), /New Testament 365/);
  assert.match(await banner(page), /Day 164/);
  await ctx.setOffline(false);
  ok('app loads with no network after the first visit');
  await ctx.close();

  // ---- Sync between two devices ----
  const A = await newPage(), B = await newPage();
  await A.page.goto(base);
  await A.page.evaluate(() => { localStorage.nt365v1 = JSON.stringify([1, 2, 3]); });  // pre-sync progress
  await A.page.reload();
  await A.page.click('#syncBtn');
  await A.page.getByRole('button', { name: 'Create sync code' }).click();
  const code = (await A.page.locator('#syncCodeText').innerText()).trim();
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await B.page.goto(base);
  await B.page.locator('#card-5 .complete-btn').click();         // B has its own progress too
  await B.page.click('#syncBtn');
  await B.page.fill('#joinCode', code.toLowerCase().replace(/-/g, ''));
  await B.page.getByRole('button', { name: 'Join with code' }).click();
  await B.page.waitForFunction(() => JSON.parse(localStorage.nt365v2).g.length === 4);
  assert.deepEqual(await B.page.evaluate(() => JSON.parse(localStorage.nt365v2).g), [1, 2, 3, 5]);
  ok('second device joins with the code and merges both devices’ progress');
  await B.page.locator('#card-2 .complete-btn').click();         // unmark Day 2 on B
  await B.page.waitForTimeout(2200);                             // debounced sync
  await A.page.getByRole('button', { name: 'Sync now' }).click();
  await A.page.waitForFunction(() => !JSON.parse(localStorage.nt365v2).g.includes(2));
  assert.deepEqual(await A.page.evaluate(() => JSON.parse(localStorage.nt365v2).g), [1, 3, 5]);
  ok('un-checking a day on one device carries to the other');

  // ---- Reminders (push service mocked inside the browser) ----
  await B.ctx.grantPermissions(['notifications']);
  await B.page.addInitScript(() => {
    // Headless Chromium reports notifications as denied even when granted, so fake the permission too.
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    Notification.requestPermission = async () => 'granted';
    const fake = { endpoint: 'https://push.example/browser-1', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'pk', auth: 'ak' } }; }, unsubscribe: async () => { fake.gone = true; return true; } };
    let current = null;
    PushManager.prototype.getSubscription = async () => (current && !fake.gone ? current : null);
    PushManager.prototype.subscribe = async () => { fake.gone = false; current = fake; return fake; };
  });
  await B.page.reload();
  await B.page.click('#syncBtn');
  await B.page.selectOption('#reminderHour', '7');
  await B.page.getByRole('button', { name: 'Turn on reminder' }).click();
  await B.page.getByText('Daily reminder set for 7:00 AM.').waitFor();
  const subs = [...fakes.stores.get('nt365-push-subscriptions').values()].map(JSON.parse);
  assert.equal(subs.length, 1);
  assert.equal(subs[0].hour, 7); assert.equal(subs[0].tz, 'America/Chicago'); assert.equal(subs[0].code, code);
  ok('turning on a reminder stores the time, time zone and sync code');
  await B.page.getByRole('button', { name: 'Send a test' }).click();
  await B.page.getByText('Test sent.').waitFor();
  assert.equal(fakes.sent.at(-1).payload.title, "Test · Day 164 · Today's readings");
  ok('"Send a test" delivers a notification for today');
  await B.page.getByRole('button', { name: 'Turn off', exact: true }).click();
  await B.page.getByText('Reminders are off on this device.').waitFor();
  assert.equal(fakes.stores.get('nt365-push-subscriptions').size, 0);
  ok('turning reminders off removes the subscription');
  await A.ctx.close(); await B.ctx.close();

  // ---- Opened from a file (or Netlify Drop without functions): app works, panel explains ----
  ({ ctx, page } = await newPage());
  await page.goto(new URL('../site/index.html', import.meta.url).href);
  await page.click('#syncBtn');
  await page.getByText('This copy can’t reach it').waitFor();
  assert.match(await banner(page), /Day 164/);
  ok('without the functions, the app still works and the panel explains why sync is off');
  await ctx.close();

  // ---- iPhone in Safari (not installed): reminders ask to Add to Home Screen ----
  ({ ctx, page } = await newPage({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }));
  await page.goto(base);
  await page.click('#syncBtn');
  await page.getByText('Add to Home Screen').waitFor();
  ok('on iPhone Safari, the reminder section explains Add to Home Screen');
  await page.screenshot({ path: process.env.SHOT || '/tmp/nt365-panel.png' });
  await ctx.close();

  assert.deepEqual(errors, [], 'no page errors');
  console.log('All end-to-end checks passed.');
} finally {
  await browser.close();
  server.close();
}
