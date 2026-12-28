import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_LIMIT_MS, answerLimit, fetchAnswer } from '../src/index.js';
import { CSS, silence, slowBody, watch } from './fakes.js';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // clock: the answer's time limit
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const never: typeof fetch = async (_, init) => silence(init?.signal);

describe('fetchAnswer', () => {
  it('gives up a fetch that never answers at ANSWER_LIMIT_MS, 30 s, as a failed fetch', async () => {
    expect(ANSWER_LIMIT_MS).toBe(30_000);
    const seen = watch(fetchAnswer(CSS, undefined, never));

    await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS - 1);
    expect(seen.outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.outcome).toBe('failed');
  });

  it('uses the global fetch when it is handed none', async () => {
    const network = vi.fn(never);
    vi.stubGlobal('fetch', network);
    const seen = watch(fetchAnswer(CSS));

    await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS);
    expect(network).toHaveBeenCalledTimes(1);
    expect(seen.outcome).toBe('failed');
  });

  it('hands the input and the rest of the init to the fetch', async () => {
    const network = vi.fn(async () => new Response('x'));
    await fetchAnswer(CSS, { cache: 'reload' }, network);
    expect(network).toHaveBeenCalledWith(CSS, { cache: 'reload', signal: expect.any(AbortSignal) });
  });

  it('does not cut a body that takes longer than the limit, when the headers came in time', async () => {
    const answer = await fetchAnswer(CSS, undefined, async (_, init) => slowBody('whole', 120_000, init?.signal));
    const text = expect(answer.text()).resolves.toBe('whole');

    await vi.advanceTimersByTimeAsync(120_000);
    await text;
  });

  it('stops its timer when the fetch answers', async () => {
    await fetchAnswer(CSS, undefined, async () => new Response('x'));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops its timer when the fetch fails', async () => {
    const down = async () => Promise.reject(new TypeError('offline'));
    await expect(fetchAnswer(CSS, undefined, down)).rejects.toThrow('offline');
    expect(vi.getTimerCount()).toBe(0);
  });
});

/** What a strategy does with the plugin for one request: ask it for the request, then fetch that. */
async function begin() {
  const state: Record<string, unknown> = {};
  const request = await answerLimit.requestWillFetch({ request: new Request(CSS), state });
  return { state, request };
}

describe('answerLimit, the plugin', () => {
  it('gives up a request that is never answered at ANSWER_LIMIT_MS', async () => {
    const { request } = await begin();
    expect(request.url).toBe(CSS);
    const seen = watch(silence(request.signal));

    await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS - 1);
    expect(seen.outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.outcome).toBe('failed');
  });

  it('does not cut a body that takes longer than the limit, when the headers came in time', async () => {
    const { request, state } = await begin();
    const response = slowBody('whole', 120_000, request.signal);
    const answer = await answerLimit.fetchDidSucceed({ response, state });
    const text = expect(answer.text()).resolves.toBe('whole');

    await vi.advanceTimersByTimeAsync(120_000);
    await text;
  });

  it('stops its timer on success', async () => {
    const { state } = await begin();
    expect(vi.getTimerCount()).toBe(1);
    const response = new Response('x');
    expect(await answerLimit.fetchDidSucceed({ response, state })).toBe(response);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops its timer on failure', async () => {
    const { state } = await begin();
    await answerLimit.fetchDidFail({ state });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up each request on its own clock, when two are on the way', async () => {
    const first = await begin();
    await vi.advanceTimersByTimeAsync(10_000);
    const second = await begin();
    await answerLimit.fetchDidSucceed({ response: new Response('x'), state: second.state });

    await vi.advanceTimersByTimeAsync(20_000);
    expect(first.request.signal.aborted).toBe(true);
    expect(second.request.signal.aborted).toBe(false);
  });

  it('gives the limit to a request handed no state, and does not fail without one', async () => {
    const request = await answerLimit.requestWillFetch({ request: new Request(CSS) });
    const response = new Response('x');
    expect(await answerLimit.fetchDidSucceed({ response })).toBe(response);
    await answerLimit.fetchDidFail({});

    await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS);
    expect(request.signal.aborted).toBe(true);
  });
});

describe('a caller signal', () => {
  it('ends fetchAnswer when it is aborted, with the reason the caller gave, and stops the timer', async () => {
    const caller = new AbortController();
    const answer = fetchAnswer(CSS, { signal: caller.signal }, async (_, init) => silence(init?.signal));
    const seen = watch(answer);
    let signal: AbortSignal | null | undefined;
    void fetchAnswer(CSS, { signal: caller.signal }, async (_, init) => silence((signal = init?.signal))).catch(() => {});

    caller.abort(new Error('the caller left'));
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.outcome).toBe('failed');
    expect(signal?.reason).toEqual(new Error('the caller left'));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('that was aborted before the call ends fetchAnswer at once', async () => {
    let signal: AbortSignal | null | undefined;
    await fetchAnswer(CSS, { signal: AbortSignal.abort() }, async (_, init) => {
      signal = init?.signal;
      return new Response('x');
    });
    expect(signal?.aborted).toBe(true);
  });

  it('on the Request itself ends fetchAnswer too', async () => {
    const caller = new AbortController();
    const seen = watch(fetchAnswer(new Request(CSS, { signal: caller.signal }), undefined, async (_, init) => silence(init?.signal)));

    caller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.outcome).toBe('failed');
  });

  it('left alone, leaves the time limit working beside it', async () => {
    const seen = watch(fetchAnswer(CSS, { signal: new AbortController().signal }, never));

    await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS - 1);
    expect(seen.outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.outcome).toBe('failed');
  });

  it.each([
    ['answered', async () => new Response('x')],
    ['failed', async () => Promise.reject(new TypeError('offline'))],
  ])('has no listener of fetchAnswer left once the fetch has %s', async (_, fetcher) => {
    const caller = new AbortController();
    const added = vi.spyOn(caller.signal, 'addEventListener');
    const removed = vi.spyOn(caller.signal, 'removeEventListener');
    let signal: AbortSignal | null | undefined;

    await fetchAnswer(CSS, { signal: caller.signal }, async (__, init) => {
      signal = init?.signal;
      return fetcher();
    }).catch(() => {});

    expect(added).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledWith('abort', added.mock.calls[0][1]);
    caller.abort();
    expect(signal?.aborted).toBe(false);
  });

  /** A request with a caller's signal, as the plugin is asked for it. */
  async function beginWith(caller: AbortController) {
    const state: Record<string, unknown> = {};
    const own = new Request(CSS, { signal: caller.signal });
    const added = vi.spyOn(own.signal, 'addEventListener');
    const removed = vi.spyOn(own.signal, 'removeEventListener');
    const request = await answerLimit.requestWillFetch({ request: own, state });
    return { state, request, added, removed };
  }

  it('ends a request that goes through answerLimit', async () => {
    const caller = new AbortController();
    const { request } = await beginWith(caller);
    const seen = watch(silence(request.signal));

    caller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.outcome).toBe('failed');
  });

  it('left alone, leaves the limit of answerLimit working beside it', async () => {
    const { request } = await beginWith(new AbortController());
    const seen = watch(silence(request.signal));

    await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS);
    expect(seen.outcome).toBe('failed');
  });

  it.each(['fetchDidSucceed', 'fetchDidFail'] as const)('has no listener of answerLimit left after %s', async (callback) => {
    const caller = new AbortController();
    const { request, state, added, removed } = await beginWith(caller);

    await answerLimit[callback]({ response: new Response('x'), state });

    expect(added).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledWith('abort', added.mock.calls[0][1]);
    caller.abort();
    expect(request.signal.aborted).toBe(false);
  });
});
