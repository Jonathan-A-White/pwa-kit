# @pwa-kit/app-update

The update state machine of an installed web app (a PWA with a service worker): it finds a new build, offers it, and on the
person's tap takes it over and reloads. The banner itself stays in the app; this is its state. React 18 or later is an
optional peer dependency (`useUpdateState` needs it).

What it does:

1. Asks the browser whether there is a new build on start, on return to the foreground and every 30 minutes
   (`UPDATE_CHECK_EVERY_MS`), so a phone that keeps the app open for days still finds out. A failed check (offline) is
   ignored; the next one tries again.
2. While a build waits behind the one in control, the state is `'ready'`. The first worker ever has nothing to wait behind and
   is never offered.
3. `applyUpdate()` (the tap) posts `{ type: 'SKIP_WAITING' }` to the waiting worker and the state is `'updating'`. The page
   reloads **once**, when the controller changes: a controller change nobody asked for (a first install claiming the page,
   another tab's update) never reloads this tab. When another window's tap takes over the build this one is offering, nothing
   waits any more and this page still runs the old build: the state stays `'ready'`, and `applyUpdate()` reloads it once.
4. If the new build has not taken over within `TAKE_OVER_PATIENCE_MS` (10 s), the page reloads anyway, so an update never hangs
   on Updating…. A backgrounded tab's timer can sleep past its time: on return to the foreground an overdue update reloads
   at once. Whichever comes first reloads; the others do nothing.
5. If that reload opened the old build again with the new worker still waiting, the build is not offered a second time: the
   state is `'stuck'` (see [When the old worker holds the new one back](#when-the-old-worker-holds-the-new-one-back)).

## Install

From GitHub, by pinned commit (there is no registry; `prepare` builds the libraries on install). The repo's
[README](../../README.md#install) has the full SHA to pin and the npm 11 `allowScripts` note.

```bash
npm install github:Jonathan-A-White/pwa-kit#<full commit SHA>
```

## Use

```tsx
import { applyUpdate, startAppUpdates, useUpdateState } from 'pwa-kit/app-update';

const registration = await navigator.serviceWorker.register('/sw.js');
startAppUpdates({ container: navigator.serviceWorker, registration, reload: () => location.reload() });

export function UpdateBanner() {
  const update = useUpdateState(); // 'none' | 'ready' | 'updating' | 'stuck'
  if (update === 'ready') return <button onClick={applyUpdate}>Update ready</button>;
  if (update === 'updating') return <button disabled>Updating…</button>;
  if (update === 'stuck') return <p role="status">Close the app and open it again to finish the update.</p>;
  return null;
}
```

Name each state you draw and draw nothing for the rest, as above. A banner that says 'Update ready' for everything but `'none'`
and `'updating'` offers a button that does nothing while the state is `'stuck'`.

The service worker handles the message, and claims the windows when it activates:

```ts
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
```

`startAppUpdates` takes `container` (`navigator.serviceWorker`), `registration` and `reload` as arguments, so a test passes
fakes (see `tests/appUpdate.test.ts`). It returns `{ apply, checkNow, stop }`; starting again stops the first. `stop` removes
its listeners and timers and puts the state back to `'none'`.

### When the old worker holds the new one back

The browser does not let a new worker take over while the old one still has an event in flight (a request it answers, asked for
by this page or by another window; a push; a notification's tap), even when the new one was told `SKIP_WAITING`. The tap then
ends in the reload of step 4, into the old build, with the same worker still waiting. Offering it again would send the person
round in circles, so:

- The tap is remembered in `sessionStorage` (the key `pwa-kit:app-update:tapped`, the value the running `version`). A page that
  opens after it with a worker still waiting is `'stuck'`: it tells that worker `SKIP_WAITING` again by itself, at once and each
  time the app is hidden.
- When the worker takes over, the page reloads once and the new build runs, with no second tap. So a tap makes two reloads at
  most: its own, and the take-over's.
- **What the banner should do:** show plain words and no button: "Close the app and open it again to finish the update."
  `applyUpdate()` does nothing in this state. Leave out what goes with an offer (the summary of what is new, Later).
- The tap is forgotten when the worker takes over, when another `version` runs, or when a yet newer build is found, which is
  offered as `'ready'`.
- Give `startAppUpdates` your `version`. Without it a page that opens after the take-over cannot tell which build it is, and
  reloads once more to be sure.
- Storage that is missing or throws is lived with: the tap is not remembered, and the build is offered again as before 0.3.0.

Closing a window does not end a request its worker is still making. Chromium gives up on the old worker 5 minutes after the
tap, and a page left open then reloads into the new build by itself. An app closed and opened again sooner than that, whose
browser kept the worker running, starts a new session and offers the build again.

`browser/stuck.mjs` shows all this in a real Chromium (it needs a folder with Playwright; the file says how).

### The quiet take-over (optional)

A build that changes nothing the person can see is not worth a banner. Give `startAppUpdates` the running version and a
function that says whether the app's changelog has news since it:

```ts
startAppUpdates(deps, {
  version: APP_VERSION,
  hasNewsSince: async (version) => (await readWaitingChangelog()).some((entry) => isAfter(entry, version)),
});
```

`hasNewsSince` may answer now or return a promise (an app may read the waiting build's changelog fresh from the server).
It is asked once per waiting build, and a promise has 30 s to settle: after that the build is offered, and what the promise
says later is ignored.

- `false`: the build is never offered (the state stays `'none'`). It takes over at start-up, or the next time the app is
  hidden, never while the person uses it, and the page then reloads once the new worker has taken control, so it does not
  keep running the old build under the new worker. If the take-over landed while the person was looking, the page reloads at
  the next hide instead; if the person came back before the worker took control, nothing reloads. A take-over that did not
  happen (the worker was held) is asked for again at the next hide.
- `true`: the build is offered as above.
- A rejection, a throw, an answer that is not a boolean (`null`, `undefined`), or no answer within 30 s: the news cannot be
  judged, so the build is offered. A build is never taken over quietly on a judge that could not answer.

Without `hasNewsSince` the quiet take-over is off and every waiting build is offered (`version` alone does nothing).

## API

| Export | What it is |
| --- | --- |
| `startAppUpdates(deps, options?)` | starts watching; returns `{ apply, checkNow, stop }` |
| `applyUpdate()` | the tap: takes over the waiting build and reloads once |
| `useUpdateState()` | React hook: `'none'`, `'ready'`, `'updating'` or `'stuck'` |
| `getUpdateState()` | the same state, for code outside React |
| `UPDATE_CHECK_EVERY_MS` | 30 minutes |
| `TAKE_OVER_PATIENCE_MS` | 10 seconds |
| `WorkerLike`, `UpdateContainer`, `UpdateRegistration` | the slices of the service worker API it needs, for fakes |
| `UpdateState`, `AppUpdates`, `AppUpdateOptions` | types |

The state is module-wide: one app, one registration.
