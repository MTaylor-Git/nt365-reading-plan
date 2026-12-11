// End-to-end check of the app in Chromium, served from a sub-path the way GitHub Pages serves it,
// with the GitHub Gist API faked in memory. Run with: node tests/e2e.mjs
// (needs Playwright with Chromium available to `require('playwright')`)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const PREFIX = '/nt365-reading-plan/';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ics': 'text/calendar; charset=utf-8' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith(PREFIX)) { res.writeHead(404); res.end(); return; }
  const rel = url.pathname.slice(PREFIX.length) || 'index.html';
  try {
    const body = await readFile(new URL('../site/' + rel, import.meta.url));
    res.writeHead(200, { 'content-type': types[rel.slice(rel.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}${PREFIX}`;
execFileSync(process.execPath, [new URL('../scripts/build-calendars.mjs', import.meta.url).pathname], { env: { ...process.env, SITE_URL: base } });

// In-memory GitHub Gist API. Only "Bearer good-token" is accepted.
const gists = new Map(); const ghCalls = [];
async function fakeGitHub(route) {
  const req = route.request(), url = new URL(req.url());
  ghCalls.push(req.method() + ' ' + url.pathname);
  const send = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH' } });
  if (req.headers()['authorization'] !== 'Bearer good-token') return send(401, { message: 'Bad credentials' });
  const view = (id, g) => ({ id, public: g.public, files: Object.fromEntries(Object.entries(g.files).map(([n, f]) => [n, { filename: n, content: f.content, truncated: false }])) });
  if (url.pathname === '/gists' && req.method() === 'GET') return send(200, [...gists].map(([id, g]) => view(id, g)));
  if (url.pathname === '/gists' && req.method() === 'POST') {
    const body = req.postDataJSON(); const id = 'g' + (gists.size + 1);
    gists.set(id, { public: body.public, files: body.files }); return send(201, view(id, gists.get(id)));
  }
  const m = url.pathname.match(/^\/gists\/(\w+)$/);
  if (!m || !gists.has(m[1])) return send(404, { message: 'Not Found' });
  if (req.method() === 'PATCH') Object.assign(gists.get(m[1]).files, req.postDataJSON().files);
  return send(200, view(m[1], gists.get(m[1])));
}
const gistState = () => JSON.parse([...gists.values()][0].files['nt365-progress.json'].content);

const browser = await chromium.launch();
const errors = [];
async function newPage(opts = {}) {
  const ctx = await browser.newContext({ timezoneId: 'America/Chicago', viewport: { width: 390, height: 844 }, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await ctx.route('https://api.github.com/**', fakeGitHub);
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
  ok('?day=N opens that day; passage links point to Bible Gateway NIV');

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

  assert.deepEqual(ghCalls, [], 'nothing is sent to GitHub until sync is turned on');

  // ---- Sync between two devices through a private gist ----
  const A = await newPage(), B = await newPage();
  await A.page.goto(base);
  await A.page.evaluate(() => { localStorage.nt365v1 = JSON.stringify([1, 2, 3]); });  // progress from before sync
  await A.page.reload();
  await A.page.click('#syncBtn');
  await A.page.fill('#ghToken', 'wrong-token');
  await A.page.getByRole('button', { name: 'Connect' }).click();
  await A.page.getByText('GitHub didn’t accept that token').waitFor();
  assert.equal(gists.size, 0);
  ok('a bad token is refused with a clear message');
  await A.page.fill('#ghToken', '  good-token ');
  await A.page.getByRole('button', { name: 'Connect' }).click();
  await A.page.getByText(/Last synced/).waitFor();
  assert.equal(gists.size, 1);
  assert.equal([...gists.values()][0].public, false, 'the gist is secret');
  assert.deepEqual(gistState().g, [1, 2, 3]);
  assert.equal(await A.page.evaluate(() => JSON.parse(localStorage.nt365_gist_sync).token), 'good-token');
  ok('connecting creates one secret gist holding this device’s progress');

  await B.page.goto(base);
  await B.page.locator('#card-5 .complete-btn').click();          // B has its own progress too
  await B.page.click('#syncBtn');
  await B.page.fill('#ghToken', 'good-token');
  await B.page.getByRole('button', { name: 'Connect' }).click();
  await B.page.waitForFunction(() => JSON.parse(localStorage.nt365v2).g.length === 4);
  assert.equal(gists.size, 1, 'the second device finds the existing gist');
  assert.deepEqual(await B.page.evaluate(() => JSON.parse(localStorage.nt365v2).g), [1, 2, 3, 5]);
  assert.deepEqual(gistState().g, [1, 2, 3, 5]);
  await A.page.getByRole('button', { name: 'Sync now' }).click();
  await A.page.waitForFunction(() => JSON.parse(localStorage.nt365v2 || '{"g":[]}').g.includes(5));
  ok('a second device joins with the same token and both devices merge');

  await B.page.locator('#card-2 .complete-btn').click();          // un-check Day 2 on B
  await B.page.waitForTimeout(2200);                              // debounced sync
  assert.deepEqual(gistState().g, [1, 3, 5]);
  await A.page.getByRole('button', { name: 'Sync now' }).click();
  await A.page.waitForFunction(() => !JSON.parse(localStorage.nt365v2).g.includes(2));
  assert.deepEqual(await A.page.evaluate(() => JSON.parse(localStorage.nt365v2).g), [1, 3, 5]);
  ok('un-checking a day on one device carries to the other');

  [...gists.values()][0].files = {}; gists.clear();                // gist deleted on GitHub
  await A.page.getByRole('button', { name: 'Sync now' }).click();
  await A.page.getByText('The sync gist was deleted').waitFor();
  await A.page.getByRole('button', { name: 'Turn off on this device' }).click();
  assert.equal(await A.page.evaluate(() => localStorage.nt365_gist_sync), undefined);
  assert.deepEqual(await A.page.evaluate(() => JSON.parse(localStorage.nt365v2).g), [1, 3, 5], 'progress stays');
  ok('a deleted gist is explained, and turning sync off keeps local progress');
  await A.ctx.close(); await B.ctx.close();

  // ---- Daily reminder calendar ----
  ({ ctx, page } = await newPage());
  await page.goto(base);
  await page.click('#syncBtn');
  assert.equal(await page.locator('#calendarLink').getAttribute('href'), base + 'calendar/nt365-0600.ics');
  await page.selectOption('#reminderHour', '7');
  const href = await page.locator('#calendarLink').getAttribute('href');
  assert.equal(href, base + 'calendar/nt365-0700.ics');
  const ics = await page.evaluate(async u => { const r = await fetch(u); return [r.headers.get('content-type'), await r.text()]; }, href);
  assert.match(ics[0], /text\/calendar/);
  assert.match(ics[1].replace(/\r\n /g, ''), /DTSTART:20261211T070000\r\nDURATION:PT15M\r\nSUMMARY:NT365 Day 164: Luke 1:13–25/);
  assert.match(ics[1].replace(/\r\n /g, ''), new RegExp('URL:' + base.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\?day=164'));
  await page.reload(); await page.click('#syncBtn');
  assert.equal(await page.locator('#reminderHour').inputValue(), '7');
  ok('reminder: the chosen time links to a calendar with each day’s readings, and is remembered');
  await page.screenshot({ path: process.env.SHOT || '/tmp/nt365-panel.png', fullPage: false });
  await page.locator('#syncPanel').screenshot({ path: (process.env.SHOT || '/tmp/nt365-panel.png').replace(/\.png$/, '-panel.png') });
  await ctx.close();

  // ---- Opened straight from the file: everything but the calendar link works offline ----
  ({ ctx, page } = await newPage());
  await page.goto(new URL('../site/index.html', import.meta.url).href);
  await page.click('#syncBtn');
  await page.getByRole('button', { name: 'Connect' }).waitFor();
  assert.match(await banner(page), /Day 164/);
  ok('opened from a file, the app and panel still work');
  await ctx.close();

  assert.deepEqual(errors, [], 'no page errors');
  console.log('All end-to-end checks passed.');
} finally {
  await browser.close();
  server.close();
}
