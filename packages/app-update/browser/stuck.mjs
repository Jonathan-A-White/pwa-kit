// A tap the old worker blocks, in a real Chromium (mw-mr4xgrw.100): two small builds, each with its own service worker, and a
// request the old worker answers that never ends. Not part of `npm test` (the repo has no Playwright). Build first, then:
//   node packages/app-update/browser/stuck.mjs <a folder whose node_modules has playwright-core or @playwright/test>
// It prints each step and exits 1 on the first thing that is not as it should be. It takes about 6 minutes: closing the window
// does not end the old worker's own request, so the last case waits for Chromium to give up on it, 5 minutes after the tap.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const need = createRequire(join(resolve(process.argv[2] ?? '.'), 'package.json'));
const playwright = () => {
  try {
    return need('playwright-core');
  } catch {
    return need('@playwright/test');
  }
};
const { chromium } = playwright();
const kit = readFileSync(new URL('../dist/appUpdate.js', import.meta.url));

// The page keeps its build's number, and tells the test (`said`) every state the banner goes through and every reload it asks.
const page = (build) => `<!doctype html><title>build ${build}</title><p id="build">build ${build}</p><div id="banner"></div>
<script type="importmap">{"imports":{"react":"/react.js"}}</script>
<script type="module">
import { applyUpdate, getUpdateState, startAppUpdates } from '/kit.js';
const words = { none: '', ready: 'Update ready', updating: 'Updating…', stuck: 'Close the app and open it again to finish the update.' };
let last;
const draw = () => {
  const state = getUpdateState();
  if (state === last) return;
  last = state;
  said('${build}:' + state);
  banner.replaceChildren();
  if (state === 'none') return;
  const el = document.createElement(state === 'stuck' ? 'p' : 'button');
  el.textContent = words[state];
  el.onclick = () => { applyUpdate(); draw(); };
  banner.append(el);
};
const registration = await navigator.serviceWorker.register('/sw.js');
startAppUpdates({ container: navigator.serviceWorker, registration, reload: () => { draw(); said('reload'); location.reload(); } }, { version: '${build}' });
setInterval(draw, 5);
draw();
</script>`;
const worker = (build) => `
const CACHE = 'build-${build}';
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/kit.js', '/react.js']))));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data?.type === 'SKIP_WAITING') void self.skipWaiting(); });
self.addEventListener('fetch', (e) => e.respondWith(caches.open(CACHE).then((c) => c.match(e.request)).then((r) => r ?? fetch(e.request))));
`;

let build = 1;
let hanging = [];
const server = http.createServer((request, response) => {
  if (request.url.startsWith('/hang')) return void hanging.push(response);
  const files = {
    '/': ['text/html', page(build)],
    '/sw.js': ['text/javascript', worker(build)],
    '/kit.js': ['text/javascript', kit],
    '/react.js': ['text/javascript', 'export const useSyncExternalStore = () => undefined;'],
  };
  const [type, body] = files[request.url] ?? ['text/plain', ''];
  response.writeHead(files[request.url] ? 200 : 404, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache' });
  response.end(body);
});
await new Promise((done) => server.listen(0, done));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();

const expect = (what, got, wanted) => {
  const ok = JSON.stringify(got) === JSON.stringify(wanted);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : `, wanted ${JSON.stringify(wanted)}`}`);
  if (!ok) process.exit(1);
};

/** One case: build 1 runs, build 2 waits, the request hangs (or not), he taps once; then `release` lets the old worker go. */
async function scenario(name, { hangIn, release, wanted }) {
  console.log(name);
  build = 1;
  hanging = [];
  const context = await browser.newContext();
  const open = async () => {
    const p = await context.newPage();
    p.heard = [];
    await p.exposeFunction('said', (word) => void p.heard.push(word));
    await p.goto(url);
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    return p;
  };
  const first = await open();
  const second = await open();
  build = 2;
  await first.evaluate(async () => void (await (await navigator.serviceWorker.getRegistration()).update()));
  await first.getByText('Update ready').waitFor();
  if (hangIn) {
    const from = hangIn === 'this page' ? first : second;
    await from.evaluate(() => void fetch('/hang').catch(() => 0));
    while (!hanging.length) await first.waitForTimeout(20);
  }
  first.heard.length = 0;
  const at = Date.now();
  await first.getByText('Update ready').click();
  if (release) {
    await first.getByText('Close the app and open it again to finish the update.').waitFor({ timeout: 20_000 });
    console.log(`  after ${Date.now() - at} ms the page is back:`, await first.locator('body > *:not(script)').allInnerTexts());
    await first.waitForTimeout(3000);
    expect('held: his tap, one reload, never offered again', first.heard, ['1:updating', 'reload', '1:stuck']);
    await release({ second });
  }
  await first.getByText('build 2').waitFor({ timeout: 330_000 });
  console.log(`  build 2 is on the screen ${Math.round((Date.now() - at) / 1000)} s after the tap`);
  await first.waitForTimeout(3000);
  expect('the new build runs with no second tap', await first.locator('#build').innerText(), 'build 2');
  expect('everything the page said since his tap', first.heard, wanted);
  expect('nothing is remembered', await first.evaluate(() => sessionStorage.length), 0);
  await context.close();
}

const held = ['1:updating', 'reload', '1:stuck', '1:none', 'reload', '2:none'];
await scenario('nothing in flight', { wanted: ['1:updating', 'reload', '2:none'] });
await scenario('a second window has a request that never ends; then it ends', {
  hangIn: 'the second window',
  release: () => hanging.forEach((response) => response.end('done')),
  wanted: held,
});
await scenario('this page has a request that never ends; then it ends', {
  hangIn: 'this page',
  release: () => hanging.forEach((response) => response.end('done')),
  wanted: held,
});
await scenario('a second window has a request that never ends; then the window is closed', {
  hangIn: 'the second window',
  release: ({ second }) => second.close(),
  wanted: held,
});
console.log('all as it should be');
await browser.close();
server.close();
