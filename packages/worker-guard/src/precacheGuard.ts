// A service worker's guard over its precached scripts and stylesheets. A half-deployed site can answer a missing
// stylesheet with the app page (200 text/html); the worker precaches that, a hashed URL is never fetched again, and
// X-Content-Type-Options: nosniff makes the browser refuse it as CSS for good. So an asset is kept and served only if
// its Content-Type fits its extension. One that does not is never served: it is fetched again from the network, and a
// fit answer replaces it under the same key. It is not deleted first, or the precache would forget it had the file, and
// the app would fail offline until the next worker install. Each of those trips to the network has the worker's time
// limit (answerLimit.ts).

import { fetchAnswer } from './answerLimit.js';

/** What a response must say it is for a URL path, or undefined when the path is not a script or stylesheet. */
function expectedType(pathname: string): RegExp | undefined {
  if (pathname.endsWith('.css')) return /^text\/css\b/i;
  if (pathname.endsWith('.js') || pathname.endsWith('.mjs')) return /^(text|application)\/(x-)?(javascript|ecmascript)\b/i;
  return undefined;
}

/** True for a path the guard watches: a .css or .js (or .mjs) file. */
export function isGuardedAsset(pathname: string): boolean {
  return expectedType(pathname) !== undefined;
}

/** True when `response` is a fit answer for `url` (a path the guard does not watch always fits). */
export function typeFits(url: string, response: Response): boolean {
  const expected = expectedType(new URL(url).pathname);
  return expected === undefined || expected.test(response.headers.get('Content-Type') ?? '');
}

async function precacheCaches(storage: CacheStorage): Promise<Cache[]> {
  const names = (await storage.keys()).filter((name) => name.startsWith('workbox-precache'));
  return Promise.all(names.map((name) => storage.open(name)));
}

/** Puts `answer` under the precache key only when it is one to keep. */
async function keepIfFit(cache: Cache, key: Request, answer: Response): Promise<void> {
  if (answer.ok && typeFits(key.url, answer)) await cache.put(key, answer);
}

/** On activate: every precached script or stylesheet of the wrong type is fetched again, past the HTTP cache. */
export async function healPrecache(storage: CacheStorage): Promise<void> {
  for (const cache of await precacheCaches(storage)) {
    for (const key of await cache.keys()) {
      if (!isGuardedAsset(new URL(key.url).pathname)) continue;
      const stored = await cache.match(key);
      if (!stored || typeFits(key.url, stored)) continue;
      try {
        await keepIfFit(cache, key, await fetchAnswer(key.url, { cache: 'reload' }));
      } catch {
        // offline, or no answer in time: the wrong copy stays, never served, until serveAsset can replace it
      }
    }
  }
}

/** The answer for a request for a script or stylesheet: the precached one if its type fits, else the network's. */
export async function serveAsset(request: Request, storage: CacheStorage): Promise<Response> {
  const wrong: { cache: Cache; key: Request }[] = [];
  for (const cache of await precacheCaches(storage)) {
    for (const key of await cache.keys(request, { ignoreSearch: true })) {
      const stored = await cache.match(key);
      if (!stored) continue;
      if (typeFits(request.url, stored)) return stored;
      wrong.push({ cache, key });
    }
  }
  if (wrong.length === 0) return fetchAnswer(request);

  // Past the HTTP cache, which may hold the same wrong answer as the precache does.
  const fresh = await fetchAnswer(request, { cache: 'reload' });
  for (const { cache, key } of wrong) {
    try {
      await keepIfFit(cache, key, fresh.clone());
    } catch {
      // no room, or the body broke off: the wrong copy stays for the next request, and the page gets the answer as it is
    }
  }
  return fresh;
}
