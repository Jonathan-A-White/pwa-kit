# Changelog: @pwa-kit/whats-new

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.1.4 (2026-12-25)

- Fixed: `<CheckForUpdates>` stayed on 'Checking…', disabled, for good when the server never answered or `registration.update()`
  never settled (mw-d2lhw33). The worker's script fetch is now aborted when no headers have come within 10 s, and `update()`
  has 30 s; either way it says it could not check and the button is live again, and a later answer changes nothing. The
  fetch's options now carry a `signal` beside `cache: 'no-store'`; a `fetch` the app passes should hand it on. Nothing else
  for an app to change: take the new pin.

## 0.1.3 (2026-12-25)

- Fixed: a changelog load that never answered never settled, so `pwa-kit/app-update` never offered that waiting build and no
  'Update ready' showed (mw-6oxv6hp). `fetchChangelog`, and `useChangelog` through it, now aborts and rejects when no answer
  has begun within 10 s; a slow body is never cut off. The request's options now carry a `signal` beside
  `cache: 'no-store'`; a `fetch` the app passes should hand it on. Nothing else for an app to change: take the new pin.
- Added: `hasNewsSince(read)`, the judge for `pwa-kit/app-update`'s `hasNewsSince` option, lifted from the copy Lampas and Postern each carried (mw-6ww.175.44).
  `read` returns the waiting build's changelog; a changelog that cannot be read rejects, and the banner is offered. Also exports the type `ReadChangelog`.

## Moved to pwa-kit (2026-10-16)

- Changed (breaking): moved from bsv-kit at f668445cdf49b53c11cb932a4b8475c0154ec404, where this was @bsv-kit/whats-new 0.1.2. The package is now
  `@pwa-kit/whats-new` and its entry points are `pwa-kit/whats-new` and `pwa-kit/whats-new/styles.css`; the code is unchanged. Migration: install
  `github:Jonathan-A-White/pwa-kit#<full commit SHA>` and change `bsv-kit/whats-new` to `pwa-kit/whats-new` in each import.
  The `bk-whats-new__*` class names and `--bk-whats-new-*` properties keep their names.
- The entries below were written in [bsv-kit](https://github.com/Jonathan-A-White/bsv-kit), whose history before that
  commit is this package's past.

## 0.1.2 (2026-10-10)

- Fixed: the link from the version to `CHANGELOG.md` no longer lands at the top of the file when the running version wrote
  no entry (mw-s061bg.13). `versionLink` takes the optional `listed` (the versions the changelog lists) and links to the
  newest listed version at or below the running one; new `linkedVersion` names that version for the link's words. Without
  `listed` it behaves as before.

## 0.1.1 (2026-10-10)

- Fixed: Check for updates no longer says "Up to date" when nothing was checked (mw-s061bg.12). Offline
  (`navigator.onLine` false), or when the worker's script cannot be fetched from the server, it says "Couldn't check"
  and the button tries again; with no service worker to ask it says "Updates are not checked here" (new label
  `unavailable`). New optional `fetch` prop and `UpdateRegistration.active`. "Up to date" now needs the server to have answered.

## 0.1.0 (2026-10-09)

- New: `useChangelog`, `summarise`, `UpdateSummary`, `WhatsNewSheet`, `WhatsNewList`, `CheckForUpdates` and
  `versionLink`: the Update ready banner's summary, a one-time What's new sheet after an update (never on a first
  install), the versions list for About, a Check for updates button, and the link from the version to
  `CHANGELOG.md` on GitHub (mw-s061bg.2). Themed by `--bk-whats-new-*` and `bk-whats-new__*` classes
  (`bsv-kit/whats-new/styles.css`).
