# @pwa-kit/worker-guard

For a service worker, never for a page: a time limit on the wait for the network to begin an answer, and a guard against a script or
stylesheet that was precached with the wrong type. No React, no DOM, no dependency (not Workbox either), and no other library of the
kit imports it.

<!-- toc -->

- [Why](#why)
- [Install](#install)
- [The lines for sw.ts](#the-lines-for-swts)
- [The time limit](#the-time-limit)
- [The precache guard](#the-precache-guard)
- [API](#api)

<!-- /toc -->

## Why

A half-dead mobile connection neither answers a request nor fails it. An open request keeps the service worker busy, and a new version
waits for the busy one, so the app stays on the old build. Workbox's own precache fetches (at install, and for a precached file missing
from its cache) have no time limit.

A half-deployed site can also answer a missing stylesheet with the app page (`200 text/html`). The worker precaches that, a hashed URL
is never fetched again, and `X-Content-Type-Options: nosniff` makes the browser refuse it as CSS for good.

## Install

From GitHub, by pinned commit (there is no registry; `prepare` builds the libraries on install). The repo's
[README](../../README.md#install) has the npm 11 `allowScripts` note. This library comes with pwa-kit 0.18.0, so pin that commit or a
later one.

```bash
npm install github:Jonathan-A-White/pwa-kit#<full commit SHA>
```

## The lines for sw.ts

For a worker built by vite-plugin-pwa's `injectManifest`, or any worker that uses `workbox-precaching`:

```ts
/// <reference lib="webworker" />
import { addPlugins, precacheAndRoute } from 'workbox-precaching';
import { answerLimit, healPrecache, isGuardedAsset, serveAsset } from 'pwa-kit/worker-guard';

declare const self: ServiceWorkerGlobalScope;

// Before precacheAndRoute, whose own listener would otherwise answer first.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'GET' && url.origin === self.location.origin && isGuardedAsset(url.pathname)) {
    event.respondWith(serveAsset(event.request, self.caches));
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([healPrecache(self.caches), self.clients.claim()]));
});

addPlugins([answerLimit]); // before precacheAndRoute: the precache's own fetches get the limit
precacheAndRoute(self.__WB_MANIFEST);
```

Each strategy the app registers takes the plugin too, and each fetch the worker makes itself goes through `fetchAnswer`:

```ts
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { answerLimit, fetchAnswer } from 'pwa-kit/worker-guard';

new CacheFirst({ cacheName: 'data', plugins: [answerLimit] });
new NetworkFirst({ cacheName: 'pages', networkTimeoutSeconds: 5, plugins: [answerLimit] });

const response = await fetchAnswer('/latest.json', { cache: 'no-store' });
```

## The time limit

`ANSWER_LIMIT_MS` is 30 s. The limit is on the wait for the answer to **begin** (its headers). It ends there and never touches the
body, so a big file on a slow line still finishes. A request given up fails as a failed fetch does (an `AbortError`), so a strategy
falls back to its cache as it would offline.

`fetchAnswer` and `answerLimit` set the request's `signal` to their own. A signal the caller put on it is replaced.

## The precache guard

- `serveAsset(request, self.caches)` serves the precached copy when its `Content-Type` fits its extension (`.css`, `.js`, `.mjs`). A
  copy that does not is deleted, and the answer comes from the network, under the time limit. A file the precache does not hold comes
  from the network too. The network's answer is not put back into the precache.
- `healPrecache(self.caches)`, on activate, deletes every wrong-typed copy and fetches it again past the HTTP cache (`cache: 'reload'`),
  keeping only an answer that is `ok` and of the right type. With no network, or no answer in time, it goes on to the next file.

Both look only in the caches whose name starts `workbox-precache`.

## API

| Export | What it is |
| --- | --- |
| `ANSWER_LIMIT_MS` | 30 000 |
| `fetchAnswer(input, init?, fetcher?)` | `fetch` (or `fetcher`), given up when no answer has begun within the limit |
| `answerLimit` | the same limit as a Workbox plugin: `requestWillFetch`, `fetchDidSucceed`, `fetchDidFail` (type `AnswerLimitPlugin`) |
| `isGuardedAsset(pathname)` | true for a script or stylesheet path |
| `typeFits(url, response)` | true when the answer's type fits the URL's extension (always true for other files) |
| `healPrecache(storage)` | put right the wrong-typed copies in the precache |
| `serveAsset(request, storage)` | the answer for a script or stylesheet request |
