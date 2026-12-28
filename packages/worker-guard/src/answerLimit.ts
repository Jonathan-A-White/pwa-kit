// How long a service worker waits for the network to BEGIN an answer (its headers) before it gives the request up.
// A half-dead mobile connection neither answers nor fails; an open request keeps the worker busy, and a new version
// waits for it. The limit ends with the headers and never touches the body: a big file on a slow line must still
// finish. Every trip to the network a worker makes should go through fetchAnswer or, for a Workbox strategy and the
// precache, answerLimit.

export const ANSWER_LIMIT_MS = 30_000;

function startLimit() {
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), ANSWER_LIMIT_MS);
  return { signal: giveUp.signal, stop: () => clearTimeout(timer) };
}

/** `fetch`, failing as a failed fetch does when no answer has begun within ANSWER_LIMIT_MS. */
export async function fetchAnswer(input: Request | string, init?: RequestInit, fetcher: typeof fetch = fetch): Promise<Response> {
  const limit = startLimit();
  try {
    return await fetcher(input, { ...init, signal: limit.signal });
  } finally {
    limit.stop();
  }
}

/** What Workbox keeps for one plugin over one request. */
type PluginState = Record<string, unknown>;

/** The callbacks of a Workbox plugin that answerLimit has, typed by their own shape, so that the kit does not depend on Workbox. */
export interface AnswerLimitPlugin {
  requestWillFetch: (param: { request: Request; state?: PluginState }) => Promise<Request>;
  fetchDidSucceed: (param: { response: Response; state?: PluginState }) => Promise<Response>;
  fetchDidFail: (param: { state?: PluginState }) => Promise<void>;
}

const stopLimit = (state: PluginState | undefined) => (state?.stop as (() => void) | undefined)?.();

/** The same limit on a Workbox strategy's own fetch (CacheFirst, NetworkFirst, the precache). */
export const answerLimit: AnswerLimitPlugin = {
  requestWillFetch: async ({ request, state }) => {
    const limit = startLimit();
    if (state) state.stop = limit.stop;
    return new Request(request, { signal: limit.signal });
  },
  fetchDidSucceed: async ({ response, state }) => {
    stopLimit(state);
    return response;
  },
  fetchDidFail: async ({ state }) => {
    stopLimit(state);
  },
};
