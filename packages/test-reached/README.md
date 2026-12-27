# @pwa-kit/test-reached

Runs the tests a change can reach, and not the rest: `npm run test:reached -- <changed files>`. It follows an app's own files, by what
they import and by the files and folders they name, and runs what it finds in three stages, smoke first. A red stage is run to its
end and the next one is not started.

It is for a script, never for a page: it needs node, git and the app's own `typescript` (an optional peer, 5 or later, which it parses
with) and `vitest`. Nothing else in pwa-kit imports it.

<!-- toc -->

- [Install](#install)
- [The script an app writes](#the-script-an-app-writes)
- [The settings](#the-settings)
- [What it runs](#what-it-runs)
- [Keep the settings true](#keep-the-settings-true)
- [The pieces](#the-pieces)

<!-- /toc -->

## Install

From GitHub, by pinned commit (there is no registry; `prepare` builds the libraries on install). The repo's
[README](../../README.md#install) has the full SHA to pin and the npm 11 `allowScripts` note.

```bash
npm install github:Jonathan-A-White/pwa-kit#<full commit SHA>
```

## The script an app writes

All of it, with `"test:reached": "tsx scripts/test-reached.ts"` in `package.json`:

```ts
// scripts/test-reached.ts: npm run test:reached -- <changed files> [--list] [--base <ref>] | --replay <file>
import { pathToFileURL } from 'node:url';
import { testReached, type ReachedConfig } from 'pwa-kit/test-reached';

export const reached: ReachedConfig = {
  // the files vitest takes as tests, as test.include says
  isTest: (path) => /^(tests\/unit\/.*\.test|features\/steps\/.*\.steps)\.tsx?$/.test(path),
  // what every test stands on: a change to one of these, or to what one imports, runs everything
  setUp: [/^vite(st)?\.config\.ts$/, /^tsconfig[^/]*\.json$/, 'tests/setup.ts'],
  smoke: 'scripts/tests/smoke.txt',
  failedBefore: 'scripts/tests/failed-before.txt',

  // the rest only where the app needs it
  isCode: (path) => /\.(tsx?|m?js|mts)$/.test(path) && !/^(public|dist)\//.test(path),
  isScript: (path) => path.startsWith('scripts/') || !path.includes('/'),
  byNameOnly: (path) => path === 'CHANGELOG.md' || path === 'public/changelog.json',
  alias: { 'virtual:pwa-register': 'tests/support/pwa-register' },
  onlySome: ['build-version.ts'],
  buildFiles: ['tests/unit/build.test.ts'],
  env: { TZ: 'UTC' },
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await testReached(reached);
```

The two lists are text files, a test's path a line, with `#` before a comment. Every path is from the app's root, the top of its git
checkout, with forward slashes.

## The settings

| Setting | What it says |
| --- | --- |
| `isTest` | the files vitest takes as tests |
| `setUp` | the vitest and vite configs, the tsconfigs, the `setupFiles` and `globalSetup` files, each a whole path or a pattern |
| `smoke` | the path of the smoke list: these always run, first |
| `failedBefore` | the path of the list of tests that turned a landing red before: a reached one runs before the rest |
| `isCode` | the files read as modules (default: every `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.mts`). Leave out scripts among the app's data |
| `isScript` | the code files a module that names them may run, so that what they import counts too (default: every one) |
| `byNameOnly` | files only a module that names the file itself reads, not one that names its folder: what every landing writes |
| `notARead` | `(module, named) => true` for a folder a module names but does not read, such as one it only hashes |
| `alias` | vitest's `resolve.alias`: a name, or the start of one ending in `/`, to a path from the root without its ending |
| `onlySome` | what the set-up files import that only a few tests stand on, so that it does not run everything |
| `buildFiles` | the tests that run a real build: a vitest run of their own at the end of their stage |
| `env`, `buildEnv` | environment variables for every vitest run, and more of them for the build files' run |

## What it runs

1. The smoke list.
2. The changed test files, and the reached ones of `failedBefore`.
3. The other reached ones.

A test is reached when it, or a module it loads, imports a changed file at run time (a type-only import does not count), or names the
file or a folder it is in, in a string. A path worked out from data is not seen. A changed file no test reaches is printed as
`no test reaches: ...`.

Everything runs, and the reason is printed, when a `setUp` file changed, or anything one imports at run time that is not in `onlySome`,
or a file an `alias` stands for, or a dependency in `package.json` or the lockfile. A new version number alone does not count.

- `--list` prints each test file and why it is picked, and runs nothing.
- `--base <ref>` is what `package.json` is compared with (default: where the branch left `origin/main`, or `main`).
- `--replay <file>` asks the rule about old red landings, and exits 1 if it would have missed one. The file is a JSON array of
  `{ batch, base, tip, failed, out_of_reach }`: a number or name, two commits, the test files that failed, and those of them the change
  could not have reached.

Every changed file of a branch: `npm run test:reached -- $(git diff --name-only --no-renames origin/main...)`.

## Keep the settings true

`isTest` and `setUp` are written by hand beside the vitest config, so a glob or a set-up file added there would be missed without a
word. One test in the app holds them to it:

```ts
import { disagreements } from 'pwa-kit/test-reached';
import { reached } from '../../scripts/test-reached';
import config from '../../vitest.config';

it('the short run and the vitest config agree', () => {
  expect(disagreements(reached, config)).toEqual([]);
});
```

It gives a line for each thing that differs: a file vitest runs and `isTest` does not take, or the other way round, over the app's
files and made-up ones; and a `setupFiles` or `globalSetup` entry `setUp` does not name. Projects written in the config count too. What
`test.exclude` takes away is left alone, as it may differ from run to run. It does not compare `alias`; and a run that narrows
`test.include` itself (`MW_TIMING=only`) should not take this test.

## The pieces

`reach` is the rule alone (a tree of files, a resolver and the changed files in, the tests and why out), `pick` makes the stages,
`runStages` runs them, `listed` and `summary` print them, `replayReport` counts a replay. `folderTree` and `relativeImports` make a tree
and a resolver. `testReached(config, argv, { root, say, run })` takes another folder, printer or runner.
