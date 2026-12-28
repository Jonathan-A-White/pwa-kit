# Changelog: @pwa-kit/own-words

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.1.0 (2026-12-28)

- New: `ownWords(err, plain, phone?)`, what a screen may say of a caught error: the error's own text when it was written for the person (a
  plain `Error` the app throws, or an error class of its own), else `plain`. A `DOMException`, the language's errors, a Dexie error, an
  error with no text and a thing that is no `Error` never show their text.
- New: `isTechnical(err)`, the same judgement as a yes or no, and `PHONE_FAILED`, a sentence to pass as `phone`.
- Errors are told by their shape, so one from another realm or from a second copy of Dexie is judged the same. No dependencies, and it
  logs nothing. Lifted from Trade Tracker's `src/core/own-words.ts`, where `isTechnical` was `isPhoneFailure`; unlike it, an `Error` with
  no text is technical too (mw-mr4xgrw.251).
