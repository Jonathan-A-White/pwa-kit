# Changelog: @pwa-kit/push

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.1.2 (2026-12-28)

- Fixed: where the phone's notification service never answered, `status()`, `subscribe()` and `unsubscribe()` waited for ever. Each
  wait on the push manager or a subscription now ends after 30 s: `status()` answers `off`, `subscribe()` throws the
  `subscribeFailed` line and `unsubscribe()` rejects. A subscription that arrives after `subscribe()` gave up is cancelled, unless the
  browser held one before, or a later try has had it or is waiting for it (mw-g4wnnpv).

## 0.1.1 (2026-12-26)

- Fixed: with no service worker registered, `status()`, `subscribe()` and `unsubscribe()` waited for ever, so a Notify me button
  stayed busy. Each now waits at most 10 s for the registration, then does what it does when the registration cannot be had:
  `status()` and `unsubscribe()` answer `off`, `subscribe()` throws the `subscribeFailed` line (mw-xiqohhq).

## 0.1.0 (2026-10-30)

- New: `createPush` with `subscribe()`, `unsubscribe()` and `status()`: Notify me on a phone. The permission is asked in plain words
  (`DEFAULT_WORDS`, every one replaceable), the browser's push manager subscribes with the backend's VAPID public key, and the
  subscription is posted to the backend once through a signer the app injects (bsv-kit's `Door` fits as it is). A denied permission or
  a phone that cannot do push is a status (`denied`, `unsupported`) holding the one plain line to show, not an error. Lifted from
  Postern's `src/services/push.ts` (mw-mr4xgrw.7). The backend, the key and the service worker registration are the app's, passed in.
  No dependencies.
- Changed from Postern: the removal is posted too (`POST /push/unsubscribe`, `paths.unsubscribe` to rename it or `null` for a backend
  with none), after the browser's subscription is cancelled; a backend that refuses the removal does not undo the cancel.
