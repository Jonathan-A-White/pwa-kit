# Changelog: @pwa-kit/test-reached

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.1.0 (2026-12-27)

- New: `pwa-kit/test-reached`: `testReached(config)`, the whole `npm run test:reached` command of an app: the tests a list of changed
  files can reach, in three stages, smoke first, a red one stopping the next, with `--list`, `--base` and `--replay` (mw-svhwiaj.49).
  Lifted from lampas (mw-svhwiaj.1), whose rule it keeps; what was the app's own is now a `ReachedConfig`.
- New: `disagreements(config, vitestConfig)`, for an app's own test: where `isTest` and `setUp` part from the vitest config.
