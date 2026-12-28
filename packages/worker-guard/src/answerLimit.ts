// How long a service worker waits for the network to BEGIN an answer (its headers) before it gives the request up.
// A half-dead mobile connection neither answers nor fails; an open request keeps the worker busy, and a new version
// waits for it. The limit ends with the headers and never touches the body: a big file on a slow line must still
// finish. Every trip to the network a worker makes should go through fetchAnswer or, for a Workbox strategy and the
// precache, answerLimit.
//
// An abort of the caller's own signal ends the wait too. The listener on that signal comes off with the timer, so a
// signal the caller keeps gathers none, and an abort after the answer has begun does not reach the body.

export const ANSWER_LIMIT_MS = 30_000;

function startLimit(caller?: AbortSignal | null) {
  const giveUp = new AbortController();
  const leave = () => giveUp.abort(caller?.reason);
  const timer = setTimeout(() => giveUp.abort(), ANSWER_LIMIT_MS);
  if (caller?.aborted) leave();
  else caller?.addEventListener('abort', leave);
  const stop = () => {
    clearTimeout(timer);
    caller?.removeEventListener('abort', leave);
  };
  return { signal: giveUp.signal, stop };
}

/** `fetch`, failing as a failed fetch does when no answer has begun within ANSWER_LIMIT_MS. */
export async function fetchAnswer(input: Request | string, init?: RequestInit, fetcher: typeof fetch = fetch): Promise<Response> {
  // As fetch reads them: init.signal, when given (null: none), stands in for the Request's own.
  const caller = init?.signal !== undefined ? init.signal : input instanceof Request ? input.signal : null;
  const limit = startLimit(caller);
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
    const limit = startLimit(request.signal);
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
