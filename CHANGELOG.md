# Changelog: pwa-kit

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

Each library keeps its own changelog; this one records the repo's releases and points at them:

- [@pwa-kit/whats-new](packages/whats-new/CHANGELOG.md)
- [@pwa-kit/tips](packages/tips/CHANGELOG.md)
- [@pwa-kit/test-preset](packages/test-preset/CHANGELOG.md)
- [@pwa-kit/alive](packages/alive/CHANGELOG.md)
- [@pwa-kit/tap](packages/tap/CHANGELOG.md)
- [@pwa-kit/day](packages/day/CHANGELOG.md)
- [@pwa-kit/launch-gate](packages/launch-gate/CHANGELOG.md)
- [@pwa-kit/app-update](packages/app-update/CHANGELOG.md)
- [@pwa-kit/picture-viewer](packages/picture-viewer/CHANGELOG.md)
- [@pwa-kit/settings](packages/settings/CHANGELOG.md)
- [@pwa-kit/requests](packages/requests/CHANGELOG.md)
- [@pwa-kit/push](packages/push/CHANGELOG.md)
- [@pwa-kit/outbox](packages/outbox/CHANGELOG.md)
- [@pwa-kit/drag-select](packages/drag-select/CHANGELOG.md)
- [@pwa-kit/test-reached](packages/test-reached/CHANGELOG.md)
- [@pwa-kit/worker-guard](packages/worker-guard/CHANGELOG.md)
- [@pwa-kit/own-words](packages/own-words/CHANGELOG.md)

## 0.19.0 (2026-12-28, not yet tagged)

- New: `pwa-kit/own-words`, what a screen may say of a caught error: `ownWords(err, plain)` gives the error's own text when it was
  written for the person, else `plain`, and `isTechnical(err)` is the same judgement as a yes or no. No dependencies
  (mw-mr4xgrw.251).
- Package versions: own-words 0.1.0; the others as in 0.18.2.

## 0.18.2 (2026-12-28, not yet tagged)

- Fixed: `pwa-kit/push`: a phone whose notification service never answers left `status()`, `subscribe()` and `unsubscribe()` waiting
  for ever. Each wait on the browser's push manager now ends after 30 s (mw-g4wnnpv).

## 0.18.1 (2026-12-28, not yet tagged)

- Fixed: `pwa-kit/worker-guard`: a precached script or stylesheet of the wrong type, once found, stayed out of the precache and failed
  offline until the next worker install. A fit answer from the network is now put back under the same precache key, and a wrong copy
  leaves the precache only when a fit one replaces it (mw-mr4xgrw.265).
- Fixed: `pwa-kit/worker-guard`: `fetchAnswer` and `answerLimit` ignored the caller's own signal. Its abort now ends the wait for the
  answer (mw-mr4xgrw.265).
- Package versions: worker-guard 0.1.1; the others as in 0.18.0.

## 0.18.0 (2026-12-28, not yet tagged)

- New: `pwa-kit/worker-guard`, for a service worker and never for a page: a 30 s limit on the wait for the network to begin an answer
  (`fetchAnswer`, and `answerLimit` for Workbox's precache and strategies), and the guard against a script or stylesheet precached
  with the wrong type (`healPrecache`, `serveAsset`) (mw-mr4xgrw.237).
- Package versions: worker-guard 0.1.0; the others as in 0.17.0.

## 0.17.0 (2026-12-27, not yet tagged)

- New: `pwa-kit/test-reached`, for an app's script and never for a page: `npm run test:reached -- <changed files>` runs the tests a change
  can reach, in three stages, smoke first, a red one stopping the next; `disagreements()` tells an app's test where its settings and
  its vitest config part (mw-svhwiaj.49). `typescript` is a new optional peer, for this entry point alone.
- Package versions: test-reached 0.1.0; the others as in 0.16.4.

## 0.16.4 (2026-12-26, not yet tagged)

- Fixed: `pwa-kit/push`: with no service worker registered, a tap on Notify me stayed busy for ever; `status()`, `subscribe()` and
  `unsubscribe()` now wait at most 10 s for the registration (mw-xiqohhq).
- Package versions: push 0.1.1; the others as in 0.16.3.

## 0.16.3 (2026-12-25, not yet tagged)

- Fixed: `pwa-kit/whats-new`: a server that never answered left **Check for updates** on 'Checking…', disabled, for good; the check
  now says it could not check after 10 s with no answer from the server, or 30 s with `update()` unsettled (mw-d2lhw33).
- Fixed: `pwa-kit/app-update`: a `hasNewsSince` that never settled meant no 'Update ready' for that build; after 30 s the build
  is offered (mw-d2lhw33).
- Package versions: whats-new 0.1.4, app-update 0.3.2; the others as in 0.16.2.

## 0.16.2 (2026-12-25, not yet tagged)

- Fixed: `pwa-kit/whats-new`: a changelog load that never answered meant no 'Update ready' for that version; `fetchChangelog` now gives up
  when no answer has begun within 10 s, and the build is offered (mw-6oxv6hp).
- Package versions: whats-new 0.1.3; the others as in 0.16.1.

## 0.16.1 (2026-12-23, not yet tagged)

- Fixed: `pwa-kit/app-update`: in a second window showing 'Update ready', a tap after the first window's tap had taken the build over did
  nothing; it now reloads the page once, and nothing reloads by itself (mw-mr4xgrw.105).
- Package versions: app-update 0.3.1; the others as in 0.16.0.

## 0.16.0 (2026-12-23, not yet tagged)

- Changed: `pwa-kit/app-update` has a new state, `'stuck'` (mw-mr4xgrw.100): an app's banner must draw it as plain words with no button,
  "Close the app and open it again to finish the update." See [packages/app-update](packages/app-update/README.md).
- Fixed: a tap on 'Update ready' that the old service worker blocks no longer reloads the old build and offers the same banner again: the
  tap is remembered across the reload, the page asks the worker again by itself, and reloads once when it takes over.
- Package versions: app-update 0.3.0; the others as in 0.15.0.

## 0.15.0 (2026-12-10, not yet tagged)

- New: `pwa-kit/drag-select`: hold one item of a list, drag to another, and the run between them is picked; the list scrolls under a finger
  resting at its edge, lifted from Lampas's `src/kit/drag-select/` (mw-fnvjof.17.421). Lego pieces: a range (`rangeBetween`), a
  hold-versus-scroll machine (`createHold`), an edge scroller (`edgeSpeed`, `createEdgeScroller`), item hit-testing and marking (`itemAt`,
  `orderOf`, `markItems`), the hold on a page (`bindHold`), all of it together (`bindDragSelect`), and a thin React hook over each
  (`usePickedRange`, `useHoldGesture`, `useEdgeScroll`, `useDragSelect`). Nothing in it knows what an item is; React is an optional peer.
  See [packages/drag-select](packages/drag-select/README.md).
- Package versions: drag-select 0.1.0; the others as in 0.14.0.

## 0.14.0 (2026-10-30, not yet tagged)

- New: `pwa-kit/outbox`: `createOutbox` with `enqueue()`, `start()`, `retry()`, `discard()` and `status()`, lifted from Postern's outbox
  and Trade Tracker's lookup runner (mw-mr4xgrw.8). Every write is put in the app's Dexie table first and the caller goes on; one sender
  takes the waiting items in order, one at a time, each with a timeout, and tries a failed one again after 1 s, doubling to 5 min. A
  client id is made when the write is queued and goes with every try, so the app's sender (which must be idempotent on it) stores a
  retried write once; a sent item is not sent again after a reload. It sends only while the page is online and visible, and gives the
  screen an honest line (`Waiting for the network`, `Sending`, `Sent`, `Could not send: <reason>`). The Dexie table, the sender and the
  words are the app's, passed in. No dependencies. See [packages/outbox](packages/outbox/README.md).
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0, picture-viewer 0.1.0, settings 0.2.0, requests 0.2.0, push 0.1.0, outbox 0.1.0.

## 0.13.0 (2026-10-30, not yet tagged)

- New: `pwa-kit/push`: `createPush` with `subscribe()`, `unsubscribe()` and `status()`, Notify me on a phone, lifted from Postern's push
  (mw-mr4xgrw.7): the permission asked in plain words, the subscription posted to the backend once through a signer the app injects
  (bsv-kit's `Door` fits), a denied permission or an unsupported phone as a status with its one plain line, and the removal posted on
  unsubscribe. The backend, the key and the service worker are the app's, passed in. No dependencies. See
  [packages/push](packages/push/README.md).
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0, picture-viewer 0.1.0, settings 0.2.0, requests 0.2.0, push 0.1.0.

## 0.12.0 (2026-10-30, not yet tagged)

- New: `pwa-kit/settings` has a connection kind (`createConnections`, `useConnectionOn`): one switch that is Off for a stranger, fields that show
  only while it is On, and nothing of it drawn while it is Off; and `link(key)`, the in-app route to any setting's row. Additive
  (mw-mr4xgrw.4).
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0, picture-viewer 0.1.0, settings 0.2.0, requests 0.2.0.

## 0.11.0 (2026-10-26, not yet tagged)

- New: `pwa-kit/requests` knows two more statuses, `built-differently` (final: the factory answered the ask another way; drawn as
  "Built another way: <note>", with " in <version>" when it landed) and `moved` (not final: the request now follows another
  story; drawn as "Now part of: <title>"). Readers land before the factory sends them: update the app's reader to pass both
  through before the writer starts to send them, since a reader that does not know a status drops it (mw-5r3p30.797).
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0, picture-viewer 0.1.0, settings 0.1.0, requests 0.2.0.

## 0.10.0 (2026-10-22, not yet tagged)

- New: `pwa-kit/requests`: `createRequests` with `fileFromTalk`, a request to the maker filed by the tutor from a talk (never a form):
  the words and who asked, the same words twice in a day as one request, a budget per day that refuses with a reason; the expected
  asks listed for the settings (`defineExpectedAsks`, `askRows`); the status of each seen through a reader the app injects
  (`refresh`, `watchStatuses`); and `RequestsList`, grouped by who asked. Carved from Lampas's feedback and requests screen
  (mw-79en7t.10). The sender, the store and the reader are the app's, passed in. React is its only peer. See
  [packages/requests](packages/requests/README.md).
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0, picture-viewer 0.1.0, settings 0.1.0, requests 0.1.0.

## 0.9.0 (2026-10-22, not yet tagged)

- New: `pwa-kit/settings` (with `pwa-kit/settings/styles.css`): `defineSetting`, a registry over injected storage that checks and
  applies a change, one searched list of rows that hides a setting whose dependency is unmet (`visibleRows`, `neededFor`,
  `rowsAt`) and a group with nothing to show (`visibleGroups`), and a `SettingsHome` of groups and a search box, carved from
  Lampas's Settings (mw-79en7t.6). The sections, groups, settings and storage are the app's, passed in as arguments. React is its
  only peer. See [packages/settings](packages/settings/README.md).
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0, picture-viewer 0.1.0, settings 0.1.0.

## 0.8.0 (2026-10-22, not yet tagged)

- New: `pwa-kit/picture-viewer`: `PictureViewer`, `usePictureViewer` and `savePicture`, Postern's full-screen picture viewer
  (pinch, drag, double tap, Close, Escape, Back, optional Save) as a shared package, drawn on the browser's top layer
  (`<dialog>` and `showModal()`) so no app screen covers it (mw-t49ebj.1). The viewer never touches history: an app wires Back
  with `usePictureViewer`, or with its own Back stack (Lampas's `useSheetBack`); see the package README. React and React DOM
  are its peers.
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0, picture-viewer 0.1.0.

## 0.7.0 (2026-10-19, not yet tagged)

- New: `pwa-kit/app-update`'s `hasNewsSince` may return a promise; a rejection or no answer offers the banner (mw-ti1qik.6).
- Changed: a quiet take-over of a build with nothing new now reloads the page, at start-up or while hidden (at the next hide
  if it landed while the person was looking), and is asked for again at the next hide if it did not happen. Postern and
  Legend, which give no `hasNewsSince`, are unaffected.
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.2.0.

## 0.6.0 (2026-10-18, not yet tagged)

- New: `pwa-kit/app-update`: `startAppUpdates`, `applyUpdate`, `useUpdateState` and `getUpdateState`, the PWA update state
  machine lifted from Postern 0.8.26 (mw-ti1qik.1). It looks for a new build on start, on return to the foreground and every
  30 minutes, offers a waiting build, and after the tap reloads once when the new worker takes over, or anyway after 10 s.
  An optional quiet take-over (`version`, `hasNewsSince`) takes a build with nothing new over without offering it. React is
  its optional peer.
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0,
  app-update 0.1.0.

## 0.5.0 (2026-10-16, not yet tagged)

- New: `pwa-kit/launch-gate`: `openWithin` and the React `LaunchGate`. The gate opens the app's store with a timeout, says
  what it waits on after 3 s, offers Try again after 10 s, and at 15 s or on a throw says it failed with Try again
  (mw-iioh3i.3). React is its optional peer.
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0, launch-gate 0.1.0.

## 0.4.0 (2026-10-16, not yet tagged)

- New: `pwa-kit/day`: `localDay`, `dayStart`, `addDays` and `isDay`, the user's own calendar day as a `'YYYY-MM-DD'` key, never the
  UTC day (mw-iioh3i.2). It imports nothing.
- New: `pwa-kit/day/eslint`: an ESLint 9 flat-config plugin with the rule `no-utc-day` against
  `toISOString().split('T')[0]`, `.slice(0, 10)` and `new Date('YYYY-MM-DD')`, and a config object an app puts in its
  `eslint.config.js`. pwa-kit's own lint uses it. ESLint is its optional peer.
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0, day 0.1.0.

## 0.3.0 (2026-10-16, not yet tagged)

- New: `pwa-kit/tap`: `createTapGuard`, `useTapGuard`, `useSettled` and the `tapSettings.ms` seam. A tap that opens, closes or
  moves the view swallows a second tap within 300 ms; a control just drawn ignores taps for 300 ms (mw-iioh3i.1). React
  is its optional peer.
- New: `pwa-kit/tap/testing`: `twoTaps` for jsdom and `twoTapsAt` for Playwright, a double tap 120 ms apart. It imports
  nothing.
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0, tap 0.1.0.

## 0.2.0 (2026-10-16, not yet tagged)

- New: `pwa-kit/test-preset`: vitest and Playwright timeouts sized for a loaded host (`vitestTimeouts`, `playwrightTimeouts`,
  `ASYNC_WAIT_MS`, `HOOK_TIMEOUT_MS`), the `MW_TIMING` filter (`timingFilter`, `playwrightTimingFilter`) and
  `settleAfterTeardown`, lifted from lampas and postern (mw-eo6dj9.1). It imports nothing.
- New: `pwa-kit/alive`: `useAlive()`, a guard for a React `setState` that runs after an await (mw-eo6dj9.1). React is
  its optional peer.
- Package versions: whats-new 0.1.2, tips 0.2.0, test-preset 0.1.0, alive 0.1.0.

## 0.1.0 (2026-10-16, not yet tagged)

- New: the repo. `@pwa-kit/whats-new` and `@pwa-kit/tips` moved from bsv-kit at
  f668445cdf49b53c11cb932a4b8475c0154ec404, where they were @bsv-kit/whats-new 0.1.2 and
  @bsv-kit/tips 0.2.0, with bsv-kit's tooling (lint, typecheck, the personal and credits checks, the consumer smoke
  test, CI). The code is unchanged.
- Changed (breaking, for an app moving from bsv-kit): the entry points are `pwa-kit/whats-new`,
  `pwa-kit/whats-new/styles.css` and `pwa-kit/tips`. Migration: install pwa-kit by commit and change `bsv-kit/` to
  `pwa-kit/` in each of those imports; the `bk-` class names, the `--bk-*` properties and tips' default storage key
  `bsv-kit:tips:dismissed` are unchanged.
- Package versions: whats-new 0.1.2, tips 0.2.0.
