// Made-up caches and a made-up network. The fetch fakes heed the signal as a real fetch does, or a test of a
// time limit could not fail.

export const PRECACHE = 'workbox-precache-v2-https://app.example/';
export const CSS = 'https://app.example/assets/a.css';
export const JS = 'https://app.example/assets/b.js';

export const reply = (type: string, text = 'x') => new Response(text, { headers: { 'Content-Type': type } });

/** Caches by name, each a Map by address; `ignoreSearch` is honoured as the Cache API does. */
export function fakeCaches(caches: Record<string, Record<string, Response>>) {
  const stores = new Map(Object.entries(caches).map(([name, entries]) => [name, new Map(Object.entries(entries))]));
  const addressOf = (key: Request | string) => (typeof key === 'string' ? key : key.url);
  const bare = (url: string) => url.split('?')[0];
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    const find = (key: Request | string, options?: CacheQueryOptions) =>
      [...store.keys()].find((url) => (options?.ignoreSearch ? bare(url) === bare(addressOf(key)) : url === addressOf(key)));
    return {
      keys: async (key?: Request | string, options?: CacheQueryOptions) => {
        const wanted = (url: string) =>
          key === undefined || (options?.ignoreSearch ? bare(url) === bare(addressOf(key)) : url === addressOf(key));
        return [...store.keys()].filter(wanted).map((url) => new Request(url));
      },
      match: async (key: Request | string, options?: CacheQueryOptions) => store.get(find(key, options) ?? '')?.clone(),
      put: async (key: Request | string, response: Response) => void store.set(addressOf(key), response),
      delete: async (key: Request | string, options?: CacheQueryOptions) => store.delete(find(key, options) ?? ''),
    };
  };
  const storage = { keys: async () => [...stores.keys()], open } as unknown as CacheStorage;
  return { storage, store: (name = PRECACHE) => stores.get(name) ?? new Map<string, Response>() };
}

/** Only the precache, holding `entries`. */
export function fakePrecache(entries: Record<string, Response>) {
  const caches = fakeCaches({ [PRECACHE]: entries });
  return { storage: caches.storage, store: caches.store() };
}

const aborted = () => new DOMException('aborted', 'AbortError');

/** A fetch whose answer never begins: it settles only when its signal is aborted. */
export const silence = (signal?: AbortSignal | null) =>
  new Promise<Response>((_, reject) => signal?.addEventListener('abort', () => reject(aborted())));

/** An answer whose headers are here at once and whose body takes `ms`; aborting the fetch breaks the body, as in a browser. */
export function slowBody(text: string, ms: number, signal?: AbortSignal | null): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const timer = setTimeout(() => { // clock: the slow body's arrival
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      }, ms);
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        controller.error(aborted());
      });
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/css' } });
}

/** How a promise stands, read without waiting for it. */
export function watch(promise: Promise<unknown>) {
  const seen = { outcome: 'waiting' as 'waiting' | 'answered' | 'failed' };
  void promise.then(
    () => (seen.outcome = 'answered'),
    () => (seen.outcome = 'failed'),
  );
  return seen;
}
