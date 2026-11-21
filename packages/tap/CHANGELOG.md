# Changelog: @pwa-kit/tap

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.2.0 (2026-11-21)

- New: `startSameControlGuard(root?)`: an app-wide rule that a second click on the SAME control (a button, a link that
  leaves the app, `[role=button]`, `[role=switch]`) within `tapSettings.ms` of the last click that went through does
  nothing, unless the control or a group around it carries `data-repeat`; returns a stop function; reads `tapSettings.ms`
  at each click. Ported from Lampas's mw-t5shinh.8 (mw-t5shinh.46).
- New: `steppingIn(source, file?)` in `pwa-kit/tap/testing`: the repeat-guard detector, which finds a `<button>` whose
  `onClick` steps a value without `data-repeat`, so an app's test makes every stepper choose.

## 0.1.0 (2026-10-16)

- New: `createTapGuard()` and `useTapGuard()`: a guard shared by the view-changing controls of a screen, so the second
  tap of a double tap (a second tap within 300 ms of an accepted one) is swallowed wherever it lands (mw-iioh3i.1).
- New: `useSettled(key)`: `settled()` is false for 300 ms after a control is drawn or `key` changes, so a tap in that
  moment does nothing; lifted from lampas.
- New: `tapSettings.ms`, the seam a test or an e2e run sets (0 = no settle); default 300.
- New: `pwa-kit/tap/testing`: `twoTaps` (jsdom) and `twoTapsAt` (Playwright, typed structurally) to tap twice, 120 ms apart.
