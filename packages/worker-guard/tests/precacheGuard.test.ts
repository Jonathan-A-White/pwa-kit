import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { healPrecache, isGuardedAsset, serveAsset, typeFits } from '../src/index.js';
import { CSS, fakeCaches, fakePrecache, JS, PRECACHE, reply, silence, slowBody, watch } from './fakes.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A network that answers each address with what `answers` says for it, and fails for the rest. */
function network(answers: Record<string, () => Response>) {
  const fetched = vi.fn<typeof fetch>(async (input) => {
    const answer = answers[input instanceof Request ? input.url : String(input)];
    if (!answer) throw new TypeError('offline');
    return answer();
  });
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

describe('the precache guard', () => {
  it('watches scripts and stylesheets only', () => {
    expect(isGuardedAsset('/assets/index-abc.css')).toBe(true);
    expect(isGuardedAsset('/assets/index-abc.js')).toBe(true);
    expect(isGuardedAsset('/assets/index-abc.mjs')).toBe(true);
    expect(isGuardedAsset('/icon-192.png')).toBe(false);
    expect(isGuardedAsset('/index.html')).toBe(false);
  });

  it('refuses the app page standing in for a stylesheet or script', () => {
    expect(typeFits(CSS, reply('text/html'))).toBe(false);
    expect(typeFits(JS, reply('text/html; charset=utf-8'))).toBe(false);
    expect(typeFits(CSS, reply('text/css; charset=utf-8'))).toBe(true);
    expect(typeFits(JS, reply('text/javascript'))).toBe(true);
    expect(typeFits(JS, reply('application/x-javascript'))).toBe(true);
    expect(typeFits(CSS, new Response(null))).toBe(false);
    expect(typeFits('https://app.example/icon-192.png', reply('text/html'))).toBe(true);
  });
});

describe('serveAsset', () => {
  it('serves a copy of the right type from the precache, with no fetch', async () => {
    const fetched = network({});
    const { storage } = fakePrecache({ [`${CSS}?__WB_REVISION__=1`]: reply('text/css', 'kept') });
    expect(await (await serveAsset(new Request(CSS), storage)).text()).toBe('kept');
    expect(fetched).not.toHaveBeenCalled();
  });

  it('does not serve a wrong-typed copy: it is deleted and fetched again', async () => {
    const fetched = network({ [CSS]: () => reply('text/css', 'from the network') });
    const { store, storage } = fakePrecache({ [CSS]: reply('text/html', '<html>') });

    expect(await (await serveAsset(new Request(CSS), storage)).text()).toBe('from the network');
    expect(store.has(CSS)).toBe(false);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('looks only in the precache caches', async () => {
    network({ [CSS]: () => reply('text/css', 'from the network') });
    const { storage, store } = fakeCaches({ 'some-data': { [CSS]: reply('text/html') } });
    expect(await (await serveAsset(new Request(CSS), storage)).text()).toBe('from the network');
    expect(store('some-data').has(CSS)).toBe(true);
  });
});

describe('healPrecache', () => {
  it('deletes a wrong-typed copy and fetches it again, past the HTTP cache', async () => {
    const fetched = network({ [CSS]: () => reply('text/css', 'fresh') });
    const { store, storage } = fakePrecache({ [CSS]: reply('text/html'), [JS]: reply('text/javascript', 'kept') });

    await healPrecache(storage);

    expect(await store.get(CSS)?.text()).toBe('fresh');
    expect(await store.get(JS)?.text()).toBe('kept');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledWith(CSS, expect.objectContaining({ cache: 'reload' }));
  });

  it('keeps no answer of the wrong type, and none that is not ok', async () => {
    network({ [CSS]: () => reply('text/html'), [JS]: () => new Response('', { status: 404 }) });
    const { store, storage } = fakePrecache({ [CSS]: reply('text/html'), [JS]: reply('text/html') });

    await healPrecache(storage);
    expect([...store.keys()]).toEqual([]);
  });

  it('leaves the rest standing when it finds no network', async () => {
    network({});
    const other = 'https://app.example/assets/c.js';
    const png = 'https://app.example/icon.png';
    const { store, storage } = fakePrecache({
      [CSS]: reply('text/html'),
      [JS]: reply('text/javascript', 'kept'),
      [other]: reply('text/html'),
      [png]: reply('image/png'),
    });

    await expect(healPrecache(storage)).resolves.toBeUndefined();
    expect([...store.keys()]).toEqual([JS, png]);
  });

  it('leaves a cache that is not the precache alone', async () => {
    network({});
    const { storage, store } = fakeCaches({ [PRECACHE]: {}, 'some-data': { [CSS]: reply('text/html') } });
    await healPrecache(storage);
    expect(store('some-data').has(CSS)).toBe(true);
  });
});

describe('a network answer that does not begin', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // clock: the answer's time limit
  });

  it('gives up a request for a stylesheet the precache does not hold after 30 s, as a failed fetch', async () => {
    vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => silence(init?.signal)));
    const seen = watch(serveAsset(new Request(CSS), fakePrecache({}).storage));

    await vi.advanceTimersByTimeAsync(29_999);
    expect(seen.outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.outcome).toBe('failed');
  });

  it('on activate gives up the file that never answers after 30 s and goes on to the next', async () => {
    const { store, storage } = fakePrecache({ [CSS]: reply('text/html'), [JS]: reply('text/html') });
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (url === CSS ? silence(init?.signal) : reply('text/javascript'))));
    const seen = watch(healPrecache(storage));

    await vi.advanceTimersByTimeAsync(29_999);
    expect(seen.outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.outcome).toBe('answered');
    expect(store.has(CSS)).toBe(false);
    expect(store.get(JS)?.headers.get('Content-Type')).toBe('text/javascript');
  });

  it('serves the whole file when the headers came in time, however slow the body is', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_: unknown, init?: RequestInit) => slowBody('body{color:#eee}', 120_000, init?.signal)));
    const answer = await serveAsset(new Request(CSS), fakePrecache({}).storage);
    const text = expect(answer.text()).resolves.toBe('body{color:#eee}');

    await vi.advanceTimersByTimeAsync(120_000);
    await text;
  });
});
