# Changelog: @pwa-kit/worker-guard

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.1.1 (2026-12-28)

- Fixed: a precached script or stylesheet of the wrong type, once found, stayed out of the precache and failed offline until the next
  worker install. `serveAsset` now puts a fit answer from the network back under the same precache key, and `healPrecache` takes a
  wrong copy out only by replacing it (mw-mr4xgrw.265).
- Fixed: `fetchAnswer` and `answerLimit` replaced the caller's own signal, so its abort was ignored. It now ends the wait for the
  answer (mw-mr4xgrw.265).

## 0.1.0 (2026-12-28)

- New: for a service worker, never for a page. `fetchAnswer` and the Workbox plugin `answerLimit` give a request up when no answer has
  begun within `ANSWER_LIMIT_MS` (30 s), and never cut a body; `healPrecache`, `serveAsset`, `isGuardedAsset` and `typeFits` keep a
  script or stylesheet precached with the wrong type from being served, and fetch it again (mw-mr4xgrw.237). Lifted from an app's own
  worker, its behaviour unchanged. No dependencies.
