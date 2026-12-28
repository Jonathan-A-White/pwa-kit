// The push subscription, with a fake PushManager, a fake permission and a fake backend: nothing here touches a network or a browser.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WORDS, PushError, createPush } from '../src/index.js';
import type { PushOptions, PushWords, RegistrationLike, SubscriptionLike } from '../src/index.js';

const PUBLIC_KEY_HEX = '02' + 'ab'.repeat(32);
// 65 bytes of a P-256 point as base64url, as a backend's VAPID key is.
const VAPID = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';

interface Call {
  path: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

function fakeBackend(answers: Record<string, { status: number; body?: unknown }> = {}) {
  const calls: Call[] = [];
  const signer = {
    async fetch(path: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) {
      const method = init?.method ?? 'GET';
      calls.push({ path, method, body: init?.body === undefined ? undefined : JSON.parse(init.body), headers: init?.headers ?? {} });
      const answer = answers[`${method} ${path}`] ?? { status: 200, body: {} };
      return { ok: answer.status >= 200 && answer.status < 300, status: answer.status, json: async () => answer.body };
    },
  };
  return { signer, calls };
}

function fakePushManager(initial: boolean) {
  const state = { held: initial, subscribeCalls: [] as unknown[], unsubscribed: 0, failSubscribe: false };
  const subscription = {
    endpoint: 'https://push.example/abc',
    toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => {
      state.held = false;
      state.unsubscribed += 1;
      return true;
    },
  };
  const registration = {
    pushManager: {
      async subscribe(options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) {
        if (state.failSubscribe) throw new Error('the push service said no');
        state.subscribeCalls.push(options);
        state.held = true;
        return subscription;
      },
      async getSubscription() {
        return state.held ? subscription : null;
      },
    },
  };
  return { state, registration };
}

function fakeNotification(permission: 'default' | 'granted' | 'denied', onAsk: 'granted' | 'denied' = 'granted') {
  const asked = { count: 0 };
  return {
    asked,
    notification: {
      permission,
      async requestPermission() {
        asked.count += 1;
        this.permission = onAsk;
        return onAsk;
      },
    },
  };
}

function setup(over: Partial<PushOptions> & { held?: boolean; permission?: 'default' | 'granted' | 'denied'; onAsk?: 'granted' | 'denied'; answers?: Record<string, { status: number; body?: unknown }> } = {}) {
  const backend = fakeBackend(over.answers);
  const manager = fakePushManager(over.held ?? false);
  const permission = fakeNotification(over.permission ?? 'default', over.onAsk ?? 'granted');
  const push = createPush({
    signer: backend.signer,
    publicKeyHex: PUBLIC_KEY_HEX,
    vapidPublicKey: VAPID,
    registration: async () => manager.registration,
    notification: permission.notification,
    supported: () => true,
    ...over,
  });
  return { push, ...backend, ...manager, ...permission };
}

describe('subscribe', () => {
  it('asks for permission, subscribes with the VAPID key and posts the subscription once, signed by the injected signer', async () => {
    const t = setup();
    const status = await t.push.subscribe();
    expect(t.asked.count).toBe(1);
    expect(t.state.subscribeCalls).toHaveLength(1);
    const options = t.state.subscribeCalls[0] as { userVisibleOnly: boolean; applicationServerKey: Uint8Array };
    expect(options.userVisibleOnly).toBe(true);
    expect(options.applicationServerKey).toBeInstanceOf(Uint8Array);
    expect(options.applicationServerKey).toHaveLength(65);
    expect(options.applicationServerKey[0]).toBe(0x04);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]).toMatchObject({
      path: '/push/subscribe',
      method: 'POST',
      body: { pubkey: PUBLIC_KEY_HEX, subscription: { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } } },
    });
    expect(t.calls[0]?.headers['Content-Type']).toBe('application/json');
    expect(status).toEqual({ state: 'on', line: DEFAULT_WORDS.on });
  });

  it('reads the VAPID key from the backend through the signer when the app gives none', async () => {
    const t = setup({ vapidPublicKey: undefined, answers: { 'GET /push/vapid-public-key': { status: 200, body: { publicKey: VAPID } } } });
    await t.push.subscribe();
    expect(t.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /push/vapid-public-key', 'POST /push/subscribe']);
    expect((t.state.subscribeCalls[0] as { applicationServerKey: Uint8Array }).applicationServerKey).toHaveLength(65);
  });

  it('does not ask again when permission is already granted', async () => {
    const t = setup({ permission: 'granted' });
    await t.push.subscribe();
    expect(t.asked.count).toBe(0);
    expect(t.calls).toHaveLength(1);
  });

  it('answers a denied permission with a status holding the one plain line, and posts nothing', async () => {
    const t = setup({ onAsk: 'denied' });
    const status = await t.push.subscribe();
    expect(status).toEqual({ state: 'denied', line: DEFAULT_WORDS.denied });
    expect(DEFAULT_WORDS.denied).toMatch(/blocked/i);
    expect(t.calls).toEqual([]);
    expect(t.state.subscribeCalls).toEqual([]);
  });

  it('does not ask again when the phone already says denied', async () => {
    const t = setup({ permission: 'denied' });
    const status = await t.push.subscribe();
    expect(status.state).toBe('denied');
    expect(t.asked.count).toBe(0);
  });

  it('says what an unsupported phone needs, and does nothing', async () => {
    const t = setup({ supported: () => false });
    const status = await t.push.subscribe();
    expect(status).toEqual({ state: 'unsupported', line: DEFAULT_WORDS.unsupported });
    expect(t.asked.count).toBe(0);
    expect(t.calls).toEqual([]);
  });

  it('throws a PushError with a plain line when the backend refuses, and undoes the browser subscription it just made', async () => {
    const t = setup({ answers: { 'POST /push/subscribe': { status: 500 } } });
    const err = await t.push.subscribe().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PushError);
    expect((err as PushError).message).toBe(DEFAULT_WORDS.backendFailed);
    expect((err as PushError).status).toBe(500);
    expect(t.state.held).toBe(false);
  });

  it('throws a PushError when the push service refuses the subscription', async () => {
    const t = setup();
    t.state.failSubscribe = true;
    const err = await t.push.subscribe().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PushError);
    expect((err as PushError).message).toBe(DEFAULT_WORDS.subscribeFailed);
    expect(t.calls).toEqual([]);
  });

  it('throws a PushError when the backend cannot give its VAPID key', async () => {
    const t = setup({ vapidPublicKey: undefined, answers: { 'GET /push/vapid-public-key': { status: 503 } } });
    const err = await t.push.subscribe().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PushError);
    expect((err as PushError).message).toBe(DEFAULT_WORDS.backendFailed);
  });
});

describe('status', () => {
  it("reads 'on' once subscribed, with the plain line", async () => {
    const t = setup();
    expect((await t.push.status()).state).toBe('off');
    await t.push.subscribe();
    expect(await t.push.status()).toEqual({ state: 'on', line: DEFAULT_WORDS.on });
  });

  it("reads 'on' on a later visit from the browser's own subscription, not from memory", async () => {
    const t = setup({ held: true, permission: 'granted' });
    expect((await t.push.status()).state).toBe('on');
  });

  it("reads 'off' when permission is not asked yet, with an invitation as its line", async () => {
    const t = setup();
    expect(await t.push.status()).toEqual({ state: 'off', line: DEFAULT_WORDS.off });
    expect(t.asked.count).toBe(0);
  });

  it("reads 'denied' with the one plain line when the phone has blocked notifications", async () => {
    const t = setup({ permission: 'denied' });
    expect(await t.push.status()).toEqual({ state: 'denied', line: DEFAULT_WORDS.denied });
  });

  it("reads 'unsupported' when the phone cannot do push", async () => {
    const t = setup({ supported: () => false });
    expect(await t.push.status()).toEqual({ state: 'unsupported', line: DEFAULT_WORDS.unsupported });
  });

  it("reads 'off' when the registration cannot be had", async () => {
    const t = setup({ permission: 'granted', registration: async () => { throw new Error('no worker'); } });
    expect((await t.push.status()).state).toBe('off');
  });
});

describe('unsubscribe', () => {
  it('cancels the browser subscription and posts the removal, and status reads off', async () => {
    const t = setup();
    await t.push.subscribe();
    t.calls.length = 0;
    const status = await t.push.unsubscribe();
    expect(t.state.unsubscribed).toBe(1);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]).toMatchObject({ path: '/push/unsubscribe', method: 'POST', body: { pubkey: PUBLIC_KEY_HEX, endpoint: 'https://push.example/abc' } });
    expect(status).toEqual({ state: 'off', line: DEFAULT_WORDS.off });
    expect((await t.push.status()).state).toBe('off');
  });

  it('still takes the subscription down when the backend refuses the removal (a push to a dead endpoint is dropped by the backend)', async () => {
    const t = setup({ answers: { 'POST /push/unsubscribe': { status: 404 } } });
    await t.push.subscribe();
    const status = await t.push.unsubscribe();
    expect(status.state).toBe('off');
    expect(t.state.held).toBe(false);
  });

  it('posts nothing when the app says its backend has no removal call', async () => {
    const t = setup({ paths: { unsubscribe: null } });
    await t.push.subscribe();
    t.calls.length = 0;
    await t.push.unsubscribe();
    expect(t.calls).toEqual([]);
    expect(t.state.unsubscribed).toBe(1);
  });

  it('does nothing when there is no subscription', async () => {
    const t = setup();
    const status = await t.push.unsubscribe();
    expect(status.state).toBe('off');
    expect(t.calls).toEqual([]);
  });
});

// With no worker registered `navigator.serviceWorker.ready` never settles: a tap on Notify me stayed busy for ever.
describe('a registration that never comes', () => {
  const LIMIT_MS = 10_000;
  const never = (): Promise<RegistrationLike> => new Promise(() => {});

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** What a call has come to so far, without waiting for it. */
  function watch(pending: Promise<unknown>) {
    const seen: { answer?: unknown; error?: unknown } = {};
    void pending.then(
      (answer) => (seen.answer = answer),
      (error: unknown) => (seen.error = error),
    );
    return seen;
  }

  it("status() waits up to the limit, then reads 'off'", async () => {
    const t = setup({ permission: 'granted', registration: never });
    const seen = watch(t.push.status());
    await vi.advanceTimersByTimeAsync(LIMIT_MS - 1);
    expect(seen).toEqual({});
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.answer).toEqual({ state: 'off', line: DEFAULT_WORDS.off });
  });

  it('the same on the default, navigator.serviceWorker.ready', async () => {
    vi.stubGlobal('navigator', { serviceWorker: { ready: never() } });
    const t = setup({ permission: 'granted', registration: undefined });
    const seen = watch(t.push.status());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect(seen.answer).toEqual({ state: 'off', line: DEFAULT_WORDS.off });
  });

  it('subscribe() throws the plain line at the limit, and posts nothing', async () => {
    const t = setup({ permission: 'granted', registration: never });
    const seen = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect(seen.error).toBeInstanceOf(PushError);
    expect((seen.error as PushError).message).toBe(DEFAULT_WORDS.subscribeFailed);
    expect(t.calls).toEqual([]);
  });

  it("unsubscribe() reads 'off' at the limit", async () => {
    const t = setup({ permission: 'granted', registration: never });
    const seen = watch(t.push.unsubscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect(seen.answer).toEqual({ state: 'off', line: DEFAULT_WORDS.off });
    expect(t.calls).toEqual([]);
  });

  it('makes no subscription on a registration that comes after the limit', async () => {
    let arrive: (registration: RegistrationLike) => void = () => {};
    const late = new Promise<RegistrationLike>((resolve) => (arrive = resolve));
    const t = setup({ permission: 'granted', registration: () => late });
    const seen = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    arrive(t.registration);
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect(seen.error).toBeInstanceOf(PushError);
    expect(t.state.subscribeCalls).toEqual([]);
    expect(t.calls).toEqual([]);
  });

  it('leaves no timer behind when the registration answers in time', async () => {
    const t = setup({ permission: 'granted' });
    await t.push.subscribe();
    expect(vi.getTimerCount()).toBe(0);
    await t.push.status();
    expect(vi.getTimerCount()).toBe(0);
    await t.push.unsubscribe();
    expect(vi.getTimerCount()).toBe(0);
    expect(t.state.unsubscribed).toBe(1);
  });
});

// A phone whose notification service never answers: the push manager's promises never settle and the button stayed busy for ever.
describe('a notification service that never answers', () => {
  const LIMIT_MS = 30_000;
  const never = <T>(): Promise<T> => new Promise<T>(() => {});

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** What a call has come to so far, without waiting for it. */
  function watch(pending: Promise<unknown>) {
    const seen: { answer?: unknown; error?: unknown } = {};
    void pending.then(
      (answer) => (seen.answer = answer),
      (error: unknown) => (seen.error = error),
    );
    return seen;
  }

  /** The fake's push manager, typed as the kit sees it, so a test can replace one of its calls. */
  const managerOf = (t: { registration: RegistrationLike }): RegistrationLike['pushManager'] => t.registration.pushManager;

  /** A push manager whose subscribe stays pending until `arrive()`, which answers every try so far with one subscription, as a browser does. */
  function slowService(over: Parameters<typeof setup>[0] = {}) {
    const t = setup({ permission: 'granted', ...over });
    const waiting: ((subscription: SubscriptionLike) => void)[] = [];
    managerOf(t).subscribe = () => new Promise<SubscriptionLike>((resolve) => waiting.push(resolve));
    const subscription: SubscriptionLike = {
      endpoint: 'https://push.example/late',
      toJSON: () => ({ endpoint: 'https://push.example/late' }),
      unsubscribe: async () => {
        t.state.unsubscribed += 1;
        return true;
      },
    };
    const arrive = async () => {
      t.state.held = true;
      for (const resolve of waiting.splice(0)) resolve(subscription);
      await vi.advanceTimersByTimeAsync(0);
    };
    return { ...t, arrive };
  }

  function expectFailed(seen: { answer?: unknown; error?: unknown }) {
    expect(seen.error).toBeInstanceOf(PushError);
    expect((seen.error as PushError).message).toBe(DEFAULT_WORDS.subscribeFailed);
  }

  it('subscribe() waits 30 s, then throws the subscribe-failed words and posts nothing', async () => {
    const t = slowService();
    const seen = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS - 1);
    expect(seen).toEqual({});
    await vi.advanceTimersByTimeAsync(1);
    expectFailed(seen);
    expect(t.calls).toEqual([]);
  });

  it("status() reads 'off' at the limit when getSubscription never settles", async () => {
    const t = setup({ permission: 'granted' });
    managerOf(t).getSubscription = never;
    const seen = watch(t.push.status());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect(seen.answer).toEqual({ state: 'off', line: DEFAULT_WORDS.off });
  });

  it('subscribe() throws at the limit when getSubscription never settles, and posts nothing', async () => {
    const t = setup({ permission: 'granted' });
    managerOf(t).getSubscription = never;
    const seen = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expectFailed(seen);
    expect(t.calls).toEqual([]);
  });

  it("unsubscribe() reads 'off' at the limit when getSubscription never settles", async () => {
    const t = setup({ permission: 'granted' });
    managerOf(t).getSubscription = never;
    const seen = watch(t.push.unsubscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect(seen.answer).toEqual({ state: 'off', line: DEFAULT_WORDS.off });
    expect(t.calls).toEqual([]);
  });

  it("unsubscribe() rejects at the limit, as a refused one does, when the subscription's unsubscribe never settles", async () => {
    const t = setup({ permission: 'granted', held: true });
    const subscription = await managerOf(t).getSubscription();
    subscription!.unsubscribe = never;
    const seen = watch(t.push.unsubscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect(seen.error).toBeInstanceOf(Error);
    expect(t.calls).toEqual([]);
  });

  it('subscribe() still throws the backend-failed words when taking down the refused subscription never settles', async () => {
    const t = setup({ permission: 'granted', answers: { 'POST /push/subscribe': { status: 500 } } });
    const subscription = await managerOf(t).subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array() });
    subscription.unsubscribe = never;
    const seen = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expect((seen.error as PushError | undefined)?.message).toBe(DEFAULT_WORDS.backendFailed);
  });

  it('unsubscribes a subscription that arrives after giving up, where the browser held none before', async () => {
    const t = slowService();
    const seen = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expectFailed(seen);
    await t.arrive();
    expect(t.state.unsubscribed).toBe(1);
    expect(t.calls).toEqual([]);
  });

  it('leaves a late subscription alone where the browser held one before', async () => {
    const t = slowService({ held: true });
    const seen = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    expectFailed(seen);
    await t.arrive();
    expect(t.state.unsubscribed).toBe(0);
  });

  it('leaves a late subscription alone where a later try still waits for it', async () => {
    const t = slowService();
    watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    const second = watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(0);
    await t.arrive();
    expect(second.answer).toEqual({ state: 'on', line: DEFAULT_WORDS.on });
    expect(t.state.unsubscribed).toBe(0);
    expect(t.calls).toHaveLength(1);
  });

  it('leaves it alone where the later try has started and is still reading what the browser holds', async () => {
    const t = slowService();
    watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    let read: (subscription: SubscriptionLike | null) => void = () => {};
    managerOf(t).getSubscription = () => new Promise((resolve) => (read = resolve));
    watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(0);
    await t.arrive();
    read(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.state.unsubscribed).toBe(0);
  });

  it('leaves a late subscription alone where a later try has had it, from another createPush on the same phone', async () => {
    const t = slowService();
    watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    // The browser answers the second try at once with the subscription the first is still waiting for.
    const late: SubscriptionLike = {
      endpoint: 'https://push.example/late',
      toJSON: () => ({}),
      unsubscribe: async () => {
        t.state.unsubscribed += 1;
        return true;
      },
    };
    managerOf(t).subscribe = async () => late;
    const other = createPush({
      signer: t.signer,
      publicKeyHex: PUBLIC_KEY_HEX,
      vapidPublicKey: VAPID,
      registration: async () => t.registration,
      notification: t.notification,
      supported: () => true,
    });
    expect((await other.subscribe()).state).toBe('on');
    await t.arrive();
    expect(t.state.unsubscribed).toBe(0);
  });

  it('unsubscribes a late subscription once every try has given up', async () => {
    const t = slowService();
    watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    watch(t.push.subscribe());
    await vi.advanceTimersByTimeAsync(LIMIT_MS);
    await t.arrive();
    expect(t.state.unsubscribed).toBeGreaterThan(0);
  });
});

describe('words', () => {
  it('the app can replace any of the words', async () => {
    const words: Partial<PushWords> = { denied: 'Notifications are blocked. Open Settings, then Safari, then Notifications.' };
    const t = setup({ permission: 'denied', words });
    expect(await t.push.status()).toEqual({ state: 'denied', line: words.denied });
    expect(t.push.words.on).toBe(DEFAULT_WORDS.on);
  });

  it('every default word is one plain sentence or label, and the unsupported line names the iPhone Home Screen need', () => {
    for (const [name, text] of Object.entries(DEFAULT_WORDS)) {
      expect(text.length, name).toBeGreaterThan(0);
      expect(text, name).not.toMatch(/\n/);
    }
    expect(DEFAULT_WORDS.unsupported).toMatch(/Home Screen/);
    expect(DEFAULT_WORDS.unsupported).toMatch(/16\.4/);
  });
});
