# pwa-kit

What every installed web app shows about itself, for React web apps on a phone, and the test settings that go with such an app. Small TypeScript libraries; the first two
were lifted from [bsv-kit](https://github.com/Jonathan-A-White/bsv-kit), where they lived until 2026-10-16:

- `@pwa-kit/whats-new`: an app's What's new, from its `changelog.json`: the summary for an Update ready banner
  (`0.5.9 · 1 new, 2 fixed · What's new`), a sheet shown once after an update (never on a first install), the list of
  versions for Settings or About, a Check for updates button, and the link from the version to `CHANGELOG.md` on GitHub.
  A React package, themed by CSS custom properties. See [packages/whats-new](packages/whats-new/README.md).
- `@pwa-kit/tips`: a list of one-time tips, which one to show now, and dismissed for good through a storage the app
  injects. No UI and no DOM. See [packages/tips](packages/tips/README.md).
- `@pwa-kit/test-preset`: vitest and Playwright timeouts sized for a loaded host, the `MW_TIMING` filter for tests that
  watch a real clock, and `settleAfterTeardown`. Plain data and functions; it imports nothing. See
  [packages/test-preset](packages/test-preset/README.md).
- `@pwa-kit/alive`: `useAlive()`, a guard for a React `setState` that runs after an await. See
  [packages/alive](packages/alive/README.md).
- `@pwa-kit/tap`: a shared tap guard (a tap that opens, closes or moves the view swallows a second tap within 300 ms; a
  control just drawn ignores taps for 300 ms) with React hooks, and `pwa-kit/tap/testing`, a two-tap helper for jsdom and
  Playwright. See [packages/tap](packages/tap/README.md).
- `@pwa-kit/day`: the user's own calendar day as a `'YYYY-MM-DD'` key (`localDay`, `dayStart`, `addDays`, `isDay`), never the UTC
  day, and `pwa-kit/day/eslint`, an ESLint rule (`no-utc-day`) against `toISOString().split('T')[0]`, `.slice(0, 10)` and
  `new Date('YYYY-MM-DD')`. See [packages/day](packages/day/README.md).
- `@pwa-kit/launch-gate`: a launch gate that opens the app's store (`openWithin`, and the React `<LaunchGate>`) with a
  timeout: it says what it waits on after 3 s, offers Try again after 10 s, and at 15 s or on a throw says it failed with
  Try again. See [packages/launch-gate](packages/launch-gate/README.md).
- `@pwa-kit/app-update`: the PWA update state machine (`startAppUpdates`, `applyUpdate`, the React hook `useUpdateState`): it looks for a
  new build on start, on return to the foreground and every 30 minutes, offers a waiting build, and on the tap reloads once when the
  new worker takes over, or anyway after 10 s. A tap the old worker blocks is not offered again: the state is `'stuck'` until the new one takes over. A build with nothing new in it can take over quietly instead (judged now or later), and the page then reloads out of sight. The banner stays in the
  app. See [packages/app-update](packages/app-update/README.md).
- `@pwa-kit/picture-viewer`: a picture shown full screen on the browser's top layer (`PictureViewer`, a `<dialog>` opened with
  `showModal()`, so no `z-index` of the app covers it): pinch, drag, double tap, Close, Escape and Back, and an optional Save.
  `usePictureViewer` wires Back for an app with none of its own. See [packages/picture-viewer](packages/picture-viewer/README.md).
- `@pwa-kit/settings`: an app's settings declared once (`defineSetting`), a registry over storage the app injects that checks and applies
  a change, one searched list of rows that hides a setting whose dependency is unmet and a group with nothing to show, and
  `SettingsHome`, a search box and the groups. Sections, groups and storage are the app's, passed in. See
  [packages/settings](packages/settings/README.md).
- `@pwa-kit/requests`: a request to the maker filed by the tutor from a talk, never a form (`createRequests`, `fileFromTalk`): the words
  and who asked, the same words twice in a day as one request, a budget per day, the expected asks listed for the settings and the
  status of each seen through a reader the app injects, and `RequestsList` grouped by who asked. Sending, storage and the reader are the
  app's. See [packages/requests](packages/requests/README.md).
- `@pwa-kit/push`: Notify me on a phone (`createPush`: `subscribe()`, `unsubscribe()`, `status()`): the permission asked in plain words, the push
  subscription posted to the backend once through a signer the app injects (bsv-kit's `Door` fits), a denied permission or an
  unsupported phone as a status with its one plain line. The backend, the key and the service worker are the app's. No dependencies. See
  [packages/push](packages/push/README.md).
- `@pwa-kit/outbox`: every write queued in the app's Dexie table first (`createOutbox`: `enqueue()`, `start()`, `retry()`, `discard()`), sent one at a
  time with a timeout and a growing retry wait (1 s to 5 min), a client id per write so a retry never doubles, only while the page is
  online and visible, and an honest status line for the screen (`Waiting for the network`, `Sent`, `Could not send: <reason>`). The
  sender is the app's, and must be idempotent on the client id. No dependencies. See [packages/outbox](packages/outbox/README.md).
- `@pwa-kit/drag-select`: hold one item of a list and drag to another, and the run between them is picked, the list scrolling under a finger
  resting at its edge. Built as Lego pieces, each usable alone: a range (`rangeBetween`), a hold-versus-scroll machine (`createHold`), an edge
  scroller (`createEdgeScroller`), item hit-testing and marking (`itemAt`, `orderOf`, `markItems`), the hold on a page (`bindHold`), all of it
  together (`bindDragSelect`), and a thin React hook over each (`useDragSelect`, `usePickedRange`, `useHoldGesture`, `useEdgeScroll`).
  What an item is, what a range means and how it looks are the app's. See the 'Lego pieces' table and the table-rows examples in
  [packages/drag-select](packages/drag-select/README.md#lego-pieces).
- `@pwa-kit/test-reached`: the tests a change can reach (`testReached`), for an app's own script and never for a page: `npm run test:reached --
  <changed files>` follows imports and the files and folders a module names, and runs what it finds in three stages, smoke first, a red
  one stopping the next. `disagreements` tells an app's test where its settings and its vitest config part. See
  [packages/test-reached](packages/test-reached/README.md).
- `@pwa-kit/worker-guard`: for a service worker, never a page: a 30 s limit on the wait for the network to begin an answer
  (`fetchAnswer`, and `answerLimit`, the same as a Workbox plugin), so a request that is never answered cannot hold a new version
  back, and the guard against a script or stylesheet precached with the wrong type (`healPrecache`, `serveAsset`). See
  [packages/worker-guard](packages/worker-guard/README.md).
- `@pwa-kit/own-words`: what a screen may say of a caught error (`ownWords`, `isTechnical`): the error's own text when it was
  written for the person, else the plain words of the place that caught it, so a database, browser or code error is never
  shown. See [packages/own-words](packages/own-words/README.md).

What belongs here: what an installed app tells the person about itself (its releases, its tips), with app-shell state
kept through storage the app hands in. Nothing here needs a key or a server of its own (push takes the app's signer, outbox the app's sender), or a browser API beyond `localStorage`, the push manager, the
service worker's registration, for worker-guard the Cache Storage and `fetch`, and, for outbox, the app's own Dexie table. Each library imports nothing from the other; a test in each says so.

What's new needs React 18 or later (`react`, `react-dom`) and alive, tap, launch-gate, app-update, picture-viewer, settings, requests and drag-select (its hooks alone) need `react` (picture-viewer `react-dom` too) (tap's core, `createTapGuard`, and its testing helper, and launch-gate's core, `openWithin`, need none); tips, test-preset, push, outbox, worker-guard and own-words need none. React
is an optional peer dependency, so an app that uses only tips or test-preset installs no React for them. day needs
nothing; ESLint 9 is the optional peer of `pwa-kit/day/eslint` alone, and `typescript` 5 or later that of `pwa-kit/test-reached`.

<!-- toc -->

- [Install](#install)
  - [Moving from bsv-kit](#moving-from-bsv-kit)
- [Examples](#examples)
- [Modules](#modules)
- [Develop](#develop)
- [Credits](#credits)

<!-- /toc -->

## Install

From GitHub, by full commit SHA (there is no registry and no tag yet); `prepare` builds the libraries on install. An app
pins a commit, never a branch:

```bash
npm install github:Jonathan-A-White/pwa-kit#c1ccd6aa6a596aa88c6d4866435b4301a23d8dd6
```

That commit is the first with whats-new and tips, pwa-kit 0.1.0 (whats-new 0.1.2, tips 0.2.0); test-preset and alive
come with pwa-kit 0.2.0, tap with 0.3.0, day with 0.4.0 launch-gate with 0.5.0 and app-update with 0.6.0 (its async `hasNewsSince` and the quiet take-over's reload with 0.7.0, its state `'stuck'` with 0.16.0) picture-viewer with 0.8.0, settings with 0.9.0 (the connection kind and `link` with 0.12.0), requests with 0.10.0 (the statuses built-differently and moved with 0.11.0), push with 0.13.0, outbox with 0.14.0, drag-select with 0.15.0, test-reached with 0.17.0, worker-guard with 0.18.0, own-words with 0.19.0, so pin a later commit for them, by its full SHA, the same way.

npm 11 warns that `pwa-kit` has an install script (`prepare`, the build) not yet covered by `allowScripts`. Allow it
with `npm install-scripts approve pwa-kit`, which adds an entry to your `package.json` keyed by the install line, for
example:

```json
"allowScripts": { "github:Jonathan-A-White/pwa-kit#c1ccd6aa6a596aa88c6d4866435b4301a23d8dd6": true }
```

Check that `package-lock.json` resolves it as `git+https://github.com/Jonathan-A-White/pwa-kit.git#<the SHA>`, not
`git+ssh`, so a machine with no GitHub key installs it too.

### Moving from bsv-kit

The entry points keep their last segment, so the move is one word per import: `bsv-kit/whats-new` becomes
`pwa-kit/whats-new`, and the same for `whats-new/styles.css` and `tips`. Change any vitest alias or `vi.mock` path that
names them too. Nothing else changes: the `bk-` class names and `--bk-whats-new-*` properties keep their names
(historical, from bsv-kit; apps already theme them), and tips' default storage key stays `bsv-kit:tips:dismissed`, so
a tip an app's user already dismissed stays dismissed.

## Examples

`pwa-kit/whats-new` and its stylesheet: the sheet shown once after an update, and the versions list in About.

```tsx
import { WhatsNewSheet, WhatsNewList, CheckForUpdates, useChangelog } from 'pwa-kit/whats-new';
import 'pwa-kit/whats-new/styles.css'; // its default look, themed by --bk-whats-new-* properties

export function About({ version }: { version: string }) {
  const entries = useChangelog(import.meta.env.BASE_URL); // reads <base>/changelog.json, null until loaded
  return (
    <>
      <WhatsNewSheet entries={entries} version={version} storageKey="myapp.lastSeenVersion" />
      <WhatsNewList entries={entries} />
      <CheckForUpdates />
    </>
  );
}
```

`pwa-kit/tips`: show each tip once, framework-free.

```ts
import { tips } from 'pwa-kit/tips';

const t = tips.createTips({
  tips: [{ id: 'long-press', text: 'Long-press a word to hear it.', event: 'reader-opened' }],
  storage: localStorage, // any { getItem, setItem }, sync or async
  key: 'myapp:tips', // optional: where the dismissed ids are kept
});

const tip = await t.nextTip('reader-opened'); // the first tip of that event not yet dismissed, or null
if (tip) {
  console.log(tip.text);
  await t.dismiss(tip.id); // dismissed for good
}
```

`pwa-kit/test-preset`: three lines in each config, and the timings an app's tests need on a loaded host.

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import { timingFilter, vitestTimeouts } from 'pwa-kit/test-preset';

export default defineConfig({
  test: { ...vitestTimeouts, ...timingFilter({ include: ['tests/**/*.test.ts'] }) }, // MW_TIMING=skip|only reads the rest
});

// playwright.config.ts
import { defineConfig } from '@playwright/test';
import { playwrightTimeouts, playwrightTimingFilter } from 'pwa-kit/test-preset';

export default defineConfig({ ...playwrightTimeouts, ...playwrightTimingFilter({ testMatch: ['**/*.e2e.ts'] }) });

// tests/setup.ts: testing-library's findBy* and waitFor wait this long
import { configure } from '@testing-library/dom';
import { ASYNC_WAIT_MS } from 'pwa-kit/test-preset';
configure({ asyncUtilTimeout: ASYNC_WAIT_MS });
```

The rule that goes with it: a real-clock wait under the preset's budget (a `setTimeout`, a `waitForTimeout`) needs a
reason in a comment beside it. The rest of the tests wait on what they are waiting for, or use fake timers. See
[packages/test-preset](packages/test-preset/README.md).

`pwa-kit/alive`: a `setState` after an await that the screen has closed on.

```tsx
import { useAlive } from 'pwa-kit/alive';

function Profile({ url }: { url: string }) {
  const alive = useAlive();
  const [x, setX] = useState<string | null>(null);
  useEffect(() => {
    fetch(url).then((r) => r.text()).then((x) => { if (alive()) setX(x); });
  }, [url, alive]);
  return <p>{x}</p>;
}
```

`pwa-kit/tap`: a sheet that opens on a tap, its backdrop's close guarded, so the second tap of a double tap cannot close it;
and `pwa-kit/tap/testing` to prove it.

```tsx
import { useState } from 'react';
import { useTapGuard } from 'pwa-kit/tap';
import { twoTaps } from 'pwa-kit/tap/testing';

function Screen() {
  const guard = useTapGuard(); // one guard per screen, shared by the controls that change the view
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={guard(() => setOpen(true))}>Open</button>
      {open && <div data-testid="backdrop" onClick={guard(() => setOpen(false))}>Sheet</div>}
    </>
  );
}

// in a test (jsdom): the second tap lands on the backdrop 120 ms later, and is swallowed
await twoTaps(screen.getByText('Open'), () => screen.queryByTestId('backdrop'));
expect(screen.getByTestId('backdrop')).toBeTruthy();
// in Playwright: await twoTapsAt(page, page.getByRole('button', { name: 'Open' }));
```

`pwa-kit/day`: the day the user's phone shows, not the UTC day, and the lint rule that keeps the other one out.

```ts
import { addDays, dayStart, localDay } from 'pwa-kit/day';

localDay();               // '2026-10-13' at 22:30 in New York (toISOString().slice(0, 10) says '2026-10-14')
dayStart('2026-10-14');   // local midnight; new Date('2026-10-14') is UTC midnight, a day early west of UTC
addDays('2026-10-31', 1); // '2026-11-01', through local calendar fields, so a DST change never skips or repeats a day
```

```js
// eslint.config.js
import dayLint from 'pwa-kit/day/eslint'; // the rule no-utc-day, on as an error
export default [/* ... */ dayLint];
```

A real UTC key (a server's) is kept with `// eslint-disable-next-line pwa-kit-day/no-utc-day -- <the reason>`. See
[packages/day](packages/day/README.md).

`pwa-kit/launch-gate`: the app's store opens behind a gate that says what is happening.

```tsx
import { LaunchGate } from 'pwa-kit/launch-gate';

<LaunchGate open={() => db.open()} waitingOn="your notes">
  {(db) => <App db={db} />}
</LaunchGate>;
// Opening… at once; Still waiting for your notes… at 3 s; Try again from 10 s; Could not open. at 15 s or on a throw
```

Do not put a full-table scan in Dexie's `on('ready')`: `open()` waits for it. See [packages/launch-gate](packages/launch-gate/README.md).

`pwa-kit/app-update`: the update banner's state, in the app, from its service worker registration.

```tsx
import { applyUpdate, startAppUpdates, useUpdateState } from 'pwa-kit/app-update';

const registration = await navigator.serviceWorker.register('/sw.js');
startAppUpdates(
  { container: navigator.serviceWorker, registration, reload: () => location.reload() },
  // optional: a build with nothing new for the person takes over quietly, never offered
  { version: APP_VERSION, hasNewsSince: (version) => entriesSince(changelog, version).length > 0 },
);

function UpdateBanner() {
  const update = useUpdateState(); // 'none' | 'ready' | 'updating' | 'stuck'
  if (update === 'ready') return <button onClick={applyUpdate}>Update ready</button>;
  if (update === 'updating') return <button disabled>Updating…</button>;
  // tapped, and the old worker still holds the new one back: nothing to tap
  if (update === 'stuck') return <p role="status">Close the app and open it again to finish the update.</p>;
  return null;
}
// the service worker listens for {type:'SKIP_WAITING'} and calls self.skipWaiting()
```

See [packages/app-update](packages/app-update/README.md).

`pwa-kit/picture-viewer`: a picture full screen, above every `z-index` the app has; Back is the app's.

```tsx
import { PictureViewer, savePicture, usePictureViewer } from 'pwa-kit/picture-viewer';

const { shown, open, close } = usePictureViewer(); // open() pushes a history entry; Back (the phone's too) closes it
// <img src={url} onClick={() => open({ src: url, name: 'wall.png' })} />
{shown && <PictureViewer {...shown} onClose={close} save={savePicture} />} // no `save`, no Save button
// An app with its own Back stack (Lampas's useSheetBack) calls that hook with the same onClose instead of usePictureViewer.
```

See [packages/picture-viewer](packages/picture-viewer/README.md).

`pwa-kit/settings`: settings declared once, searched, and hidden when they do not apply; the sections, groups and storage are the app's.

```tsx
import { SettingsHome, createRegistry, createSettingsStore, defineSetting, entryOf, rowsInOrder, visibleRows } from 'pwa-kit/settings';
import 'pwa-kit/settings/styles.css';

const sync = defineSetting({ key: 'sync', default: 'off', section: 'sync', label: 'Sync', hint: 'Keep notes on every device.',
  allowed: { kind: 'choice', values: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }] } }); // a default outside `allowed` throws
const often = defineSetting({ key: 'often', default: 'on', section: 'sync', label: 'Often', hint: 'Every five minutes.',
  allowed: sync.allowed, dependsOn: { key: 'sync', shown: (value) => value === 'on' } });
const registry = createRegistry([sync, often].map((d) => entryOf(d, createSettingsStore({ read: (k) => localStorage.getItem(k) ?? undefined, write: (k, v) => localStorage.setItem(k, v) }))));
const rows = rowsInOrder([{ id: 'sync', title: 'Sync' }], registry.entries);
visibleRows(rows, { sync: 'off' }, ''); // Sync only: Often is hidden while Sync is off
// <SettingsHome rows={rows} groups={groups} values={values} onOpenGroup={...} onOpenRow={...} />
```

A service the app can talk to is a connection (`createConnections(store).register(...)`): one switch, Off for a stranger, fields that show only
while it is On, `useConnectionOn(key)` for the rest of the app, which draws nothing of it while it is Off; `link(key)` is the route to any setting's row.

See [packages/settings](packages/settings/README.md).

`pwa-kit/requests`: the tutor files a request from a talk; the kit keeps it once a day, under a budget, with who asked, and shows the status. The sender, the store and the reader are the app's.

```tsx
import { GROWN_UP, RequestsList, createJsonStore, createRequests } from 'pwa-kit/requests';

const requests = createRequests({
  appVersion: '1.4.0', perDay: 5, store: createJsonStore(localStorage),
  send: async (request) => ({ id: await postToTheMaker(request) }), // your wire: answer the id a status will name
});
const result = await requests.fileFromTalk({ talkId: 'talk-12', words: 'I want a night mode', who: 'ruth', kind: 'setting' });
// result.outcome: 'sent' | 'duplicate' (the same words today) | 'refused' (reason: 'budget', message to show)
// <RequestsList records={await requests.list()} names={{ [GROWN_UP]: 'A grown-up', ruth: 'Ruth' }} />, grouped by who asked
```

See [packages/requests](packages/requests/README.md).

`pwa-kit/push`: Notify me on a phone. The backend, the signer (bsv-kit's `Door` fits) and the service worker are the app's.

```ts
import { createPush } from 'pwa-kit/push';

const push = createPush({ signer: door, publicKeyHex, vapidPublicKey }); // vapidPublicKey is read from the backend when left out
await push.status();      // { state: 'on' | 'off' | 'denied' | 'unsupported', line: 'the one plain line to show' }
await push.subscribe();   // asks the phone's permission, subscribes, posts the subscription once; a blocked phone is a status, not an error
await push.unsubscribe(); // cancels the subscription and posts the removal
```

On an iPhone it works only for an app on the Home Screen (iOS 16.4 or later). See [packages/push](packages/push/README.md).

`pwa-kit/outbox`: every write goes into the app's Dexie table first and the caller goes on; the sender is the app's and must be idempotent on the client id.

```ts
import { PermanentSendError, createOutbox } from 'pwa-kit/outbox';

db.version(1).stores({ outbox: 'clientId, queuedAt' }); // keyed by clientId
const outbox = createOutbox<{ text: string }>({
  table: db.table('outbox'),
  sender: async (item, { signal }) => { // may be called again for the same item.clientId: send it along so the backend stores a repeat once
    const res = await fetch('/api/notes', { method: 'POST', signal, body: JSON.stringify({ id: item.clientId, ...item.payload }) });
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) throw new PermanentSendError(`The server said ${res.status}.`);
    if (!res.ok) throw new Error(`The server said ${res.status}.`);
  },
  onStatus: (status) => (label.textContent = status.line), // 'Waiting for the network' | 'Sending' | 'Sent' | 'Could not send: <reason>' | ''
});
outbox.start();                                   // sends what waits, now and whenever the page is online and visible
await outbox.enqueue({ text: 'milk' });            // resolves once it is in the table, not once it is sent
```

See [packages/outbox](packages/outbox/README.md).

`pwa-kit/worker-guard`: in an app's `sw.ts`, the time limit on every fetch and the guard over the precache.

```ts
import { addPlugins, precacheAndRoute } from 'workbox-precaching';
import { answerLimit, healPrecache, isGuardedAsset, serveAsset } from 'pwa-kit/worker-guard';

self.addEventListener('fetch', (event) => { // before precacheAndRoute's own listener
  const url = new URL(event.request.url);
  if (event.request.method === 'GET' && url.origin === self.location.origin && isGuardedAsset(url.pathname)) {
    event.respondWith(serveAsset(event.request, self.caches));
  }
});
self.addEventListener('activate', (event) => event.waitUntil(healPrecache(self.caches)));
addPlugins([answerLimit]);
precacheAndRoute(self.__WB_MANIFEST);
```

`pwa-kit/own-words`: in a catch, the error's own words only when they were written for the person.

```ts
import { ownWords } from 'pwa-kit/own-words';

try {
  await saveList(list);
} catch (err) {
  console.error(err); // ownWords logs nothing
  setMessage(ownWords(err, 'The list was not saved.'));
}
```

## Modules

| Entry point | Exports | What it is |
| --- | --- | --- |
| `pwa-kit/whats-new` | `WhatsNewSheet`, `WhatsNewList`, `UpdateSummary`, `CheckForUpdates`, `useChangelog`, `summarise`, `versionLink`, ... | the app's What's new (React) |
| `pwa-kit/whats-new/styles.css` | | its default look |
| `pwa-kit/tips` | `tips` (`createTips`) | one-time tips, dismissed for good |
| `pwa-kit/test-preset` | `vitestTimeouts`, `ASYNC_WAIT_MS`, `HOOK_TIMEOUT_MS`, `playwrightTimeouts`, `timingFilter`, `playwrightTimingFilter`, `settleAfterTeardown` | test timeouts for a loaded host, the `MW_TIMING` filter |
| `pwa-kit/test-reached` | `testReached`, `disagreements`, `pick`, `reach`, `relativeImports`, `folderTree`, `runStages`, `replayReport`, ... | the tests a change can reach, run smoke first (for a script: node, git and the app's `typescript`) |
| `pwa-kit/alive` | `useAlive` | a guard for a `setState` after an await (React) |
| `pwa-kit/tap` | `createTapGuard`, `useTapGuard`, `useSettled`, `tapSettings`, `TAP_SETTLE_MS` | a tap guard: a second tap within 300 ms is swallowed; a control just drawn ignores taps |
| `pwa-kit/tap/testing` | `twoTaps`, `twoTapsAt` | a double tap for jsdom and Playwright tests |
| `pwa-kit/day` | `localDay`, `dayStart`, `addDays`, `isDay`, `DayError` | the user's own calendar day as a `YYYY-MM-DD` key, never the UTC day |
| `pwa-kit/day/eslint` | `plugin`, `config` (also the default export) | the ESLint rule `no-utc-day`, and a config object that turns it on |
| `pwa-kit/app-update` | `startAppUpdates`, `applyUpdate`, `useUpdateState`, `getUpdateState`, `UPDATE_CHECK_EVERY_MS`, `TAKE_OVER_PATIENCE_MS` | the PWA update state machine: check, offer, apply with reload-anyway after 10 s (React) |
| `pwa-kit/picture-viewer` | `PictureViewer`, `usePictureViewer`, `savePicture`, `pictureName`, `pinchScale`, `clampPan`, ... | a picture full screen on the top layer: pinch, drag, double tap, Close, Escape, optional Save (React) |
| `pwa-kit/settings` | `defineSetting`, `createRegistry`, `createSettingsStore`, `entryOf`, `rowsInOrder`, `visibleRows`, `neededFor`, `rowsAt`, `visibleGroups`, `SettingsHome`, ... | settings declared once, searched, hidden when they do not apply, and a settings home (React) |
| `pwa-kit/settings/styles.css` | | its default look |
| `pwa-kit/requests` | `createRequests`, `createJsonStore`, `defineExpectedAsks`, `askRows`, `watchStatuses`, `RequestsList`, `GROWN_UP`, ... | a request to the maker filed from a talk, once a day, under a budget, with who asked and the status seen (React) |
| `pwa-kit/push` | `createPush`, `DEFAULT_WORDS`, `PushError`, `urlBase64ToBytes` | Notify me on a phone: permission in plain words, the subscription posted through the app's signer, unsubscribe |
| `pwa-kit/outbox` | `createOutbox`, `PermanentSendError`, `SendTimeoutError`, `browserPage`, `itemStatus`, `queueStatus`, `DEFAULT_WORDS`, `backoffMs` | a write queued in the app's Dexie table first, sent with a timeout and retry, a client id per write, an honest status line |
| `pwa-kit/launch-gate` | `LaunchGate`, `openWithin`, `LaunchTimeout`, `DEFAULT_LAUNCH_WORDS` | a launch gate: opens the store with a timeout, says what it waits on, offers Try again (React) |
| `pwa-kit/worker-guard` | `ANSWER_LIMIT_MS`, `fetchAnswer`, `answerLimit`, `healPrecache`, `serveAsset`, `isGuardedAsset`, `typeFits` | a time limit on a service worker's fetches and the guard over its precache (for a worker, never a page) |
| `pwa-kit/own-words` | `ownWords`, `isTechnical`, `PHONE_FAILED` | what a screen may say of a caught error: its own words if written for the person, else the plain ones |

## Develop

Node 20 or later. See [CONTRIBUTING.md](CONTRIBUTING.md). The gate:

```bash
npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run build
```

## Credits

> "If I have seen further it is by standing on the shoulders of Giants."
> Isaac Newton, letter to Robert Hooke, 1675

pwa-kit stands on the work below. Each credit gives what it is used for, its licence and any changes made. None of it is
changed by us: we use each as published.

A source added or removed changes its credit in the same commit, and the credits test says so: each credit ends with its
`Kind:` (package, tool, service, idea, font or data); a package credit fails when that package is no longer in a package.json,
and every bundled font or data file must be named in backticks by a font or data credit.

Runtime libraries the app brings (peer dependencies of `@pwa-kit/whats-new`, `@pwa-kit/picture-viewer`, `@pwa-kit/settings` and `@pwa-kit/requests`):

- [React](https://react.dev): `react` and `react-dom`, the UI library `@pwa-kit/whats-new` is written for (18 or later). Licence:
  [MIT](https://github.com/facebook/react/blob/main/LICENSE). No changes. Kind: package.

Tools used to build and test (not installed by apps):

- [TypeScript](https://github.com/microsoft/TypeScript): the language and compiler. Licence:
  [Apache-2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt). No changes. Kind: package.
- [Vitest](https://vitest.dev): runs the tests. Licence: [MIT](https://github.com/vitest-dev/vitest/blob/main/LICENSE). No changes. Kind: package.
- [ESLint](https://eslint.org): the linter. Licence: [MIT](https://github.com/eslint/eslint/blob/main/LICENSE). No changes. Kind: package.
- [@testing-library/react](https://testing-library.com/docs/react-testing-library/intro): renders What's new in its
  tests. Licence: [MIT](https://github.com/testing-library/react-testing-library/blob/main/LICENSE). No changes. Kind: package.
- [@testing-library/dom](https://testing-library.com/docs/dom-testing-library/intro): finds what those tests
  render. Licence: [MIT](https://github.com/testing-library/dom-testing-library/blob/main/LICENSE). No changes. Kind: package.
- [jsdom](https://github.com/jsdom/jsdom): the page What's new's tests run in. Licence:
  [MIT](https://github.com/jsdom/jsdom/blob/main/LICENSE.txt). No changes. Kind: package.

Projects and ideas we took:

- [Workbox](https://github.com/GoogleChrome/workbox): `@pwa-kit/worker-guard`'s `answerLimit` has the shape of a Workbox plugin, and its
  guard looks in the caches Workbox's precache names; nothing of Workbox is installed or copied. Licence:
  [MIT](https://github.com/GoogleChrome/workbox/blob/v7/LICENSE). No changes. Kind: idea.
- [bsv-kit](https://github.com/Jonathan-A-White/bsv-kit): these two libraries, their tests and this repo's tooling lived there first and were
  moved here at one commit, named in each package's changelog. Licence: [MIT](https://github.com/Jonathan-A-White/bsv-kit/blob/main/LICENSE).
  Kind: idea.
- [Beads](https://github.com/steveyegge/beads): Steve Yegge's issue tracker for AI agents; the work on this repo is tracked in it.
  Licence: [MIT](https://github.com/steveyegge/beads/blob/main/LICENSE). Used as published. Kind: tool.
- [Gas Town](https://github.com/steveyegge/gastown): Steve Yegge's idea of a factory of coordinating agent roles, which shaped how
  this repo is built. Licence: [MIT](https://github.com/steveyegge/gastown/blob/main/LICENSE). We took the idea, not its code. Kind: idea.
- [Claude Code](https://www.anthropic.com/claude-code): Anthropic's coding agent, which writes the code in this repo under the
  Governor's direction. Licence: [commercial terms](https://www.anthropic.com/legal/commercial-terms). Used as a tool. Kind: tool.
