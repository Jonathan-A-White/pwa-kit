# Changelog: @pwa-kit/worker-guard

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.1.0 (2026-12-28)

- New: for a service worker, never for a page. `fetchAnswer` and the Workbox plugin `answerLimit` give a request up when no answer has
  begun within `ANSWER_LIMIT_MS` (30 s), and never cut a body; `healPrecache`, `serveAsset`, `isGuardedAsset` and `typeFits` keep a
  script or stylesheet precached with the wrong type from being served, and fetch it again (mw-mr4xgrw.237). Lifted from an app's own
  worker, its behaviour unchanged. No dependencies.
