// @vitest-environment jsdom
// A tap the old worker blocks (mw-mr4xgrw.100). His words: "I keep tapping update ready tap to reload on it does it but then
// the banner keeps staying up top". The old worker still has an event in flight, so the browser does not let the new one take
// over though it was told SKIP_WAITING; the patience reloads the page, into the old build, with the worker still waiting.
//
// Each page is a fresh copy of the module (vi.resetModules), as a reload gives the app; the registration and the session
// storage outlive it, as they do in the browser. `opened` is the page on the screen, and `reloads` counts every reload asked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppUpdateOptions, AppUpdates, WorkerLike } from '../src/index.js';

type Module = typeof import('../src/index.js');
const SKIP = { type: 'SKIP_WAITING' };
const OLD: AppUpdateOptions = { version: '0.1.167' };
const NEW: AppUpdateOptions = { version: '0.1.168' };
const PATIENCE = 10_000;

function fakeWorker(state: ServiceWorkerState = 'installed') {
  const listeners: Array<() => void> = [];
  const worker = {
    state,
    messages: [] as unknown[],
    postMessage: (message: unknown) => void worker.messages.push(message),
    addEventListener: (_type: 'statechange', listener: () => void) => void listeners.push(listener),
    become(next: ServiceWorkerState) {
      worker.state = next;
      for (const listener of [...listeners]) listener();
    },
  };
  return worker satisfies WorkerLike;
}
type FakeWorker = ReturnType<typeof fakeWorker>;

const changeListeners = new Set<() => void>();
const foundListeners = new Set<() => void>();
const container = {
  controller: {} as unknown,
  addEventListener: (_type: 'controllerchange', listener: () => void) => void changeListeners.add(listener),
  removeEventListener: (_type: 'controllerchange', listener: () => void) => void changeListeners.delete(listener),
};
const registration = {
  waiting: null as FakeWorker | null,
  installing: null as FakeWorker | null,
  update: async () => undefined,
  addEventListener: (_type: 'updatefound', listener: () => void) => void foundListeners.add(listener),
  removeEventListener: (_type: 'updatefound', listener: () => void) => void foundListeners.delete(listener),
};

let reloads = 0;
let opened: (Module & { updates: AppUpdates }) | undefined;

/** The page is loaded (again): the last one's listeners are gone with it, and its module's state too. */
async function openPage(options?: AppUpdateOptions): Promise<Module> {
  opened?.updates.stop();
  vi.resetModules();
  const module: Module = await import('../src/index.js');
  opened = { ...module, updates: module.startAppUpdates({ container, registration, reload: () => void reloads++ }, options) };
  return module;
}

/** The browser lets the waiting worker take over: nothing waits, and the open page hears of its new controller. */
function takesOver(): void {
  registration.waiting = null;
  container.controller = {};
  for (const listener of [...changeListeners]) listener();
}

/** A newer build is found and waits, in the place of any that waited before it. */
function newerBuildWaits(): FakeWorker {
  const worker = fakeWorker('installing');
  registration.installing = worker;
  for (const listener of [...foundListeners]) listener();
  const before = registration.waiting;
  registration.waiting = worker;
  registration.installing = null;
  before?.become('redundant');
  worker.become('installed');
  return worker;
}

function look(value: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** His tap on 'Update ready', and the patience's reload after it, with the worker held. */
function tapAndWaitOut(page: Module): void {
  page.applyUpdate();
  expect(page.getUpdateState()).toBe('updating');
  vi.advanceTimersByTime(PATIENCE);
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  reloads = 0;
  registration.waiting = fakeWorker();
  registration.installing = null;
  container.controller = {};
  look('visible');
});
afterEach(() => {
  opened?.updates.stop();
  opened = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe.each([
  ['with a version', OLD, NEW],
  ['with no version given', undefined, undefined],
])('a tap the old worker blocks, %s', (_name, old, next) => {
  it('is not offered again after the reload: the page is stuck, and tells the worker again by itself', async () => {
    const worker = registration.waiting!;
    const first = await openPage(old);
    expect(first.getUpdateState()).toBe('ready');
    tapAndWaitOut(first);
    expect(reloads).toBe(1);
    expect(worker.messages).toEqual([SKIP]);

    const again = await openPage(old);
    expect(again.getUpdateState()).toBe('stuck');
    expect(worker.messages).toEqual([SKIP, SKIP]);
    vi.advanceTimersByTime(PATIENCE * 6);
    expect(again.getUpdateState()).toBe('stuck');
    expect(reloads).toBe(1);
  });

  it('is told again each time the app is hidden, and never reloads for it', async () => {
    const worker = registration.waiting!;
    tapAndWaitOut(await openPage(old));
    const again = await openPage(old);
    look('hidden');
    expect(worker.messages).toHaveLength(3);
    look('visible');
    expect(worker.messages).toHaveLength(3);
    look('hidden');
    expect(worker.messages).toHaveLength(4);
    expect(again.getUpdateState()).toBe('stuck');
    expect(reloads).toBe(1);
  });

  it('reloads once when the worker takes over at last, and the new build starts with nothing remembered', async () => {
    tapAndWaitOut(await openPage(old));
    const again = await openPage(old);
    takesOver();
    expect(again.getUpdateState()).toBe('none');
    expect(sessionStorage).toHaveLength(0);
    takesOver();
    look('hidden');
    expect(reloads).toBe(2);

    const fresh = await openPage(next);
    expect(fresh.getUpdateState()).toBe('none');
    look('visible');
    look('hidden');
    vi.advanceTimersByTime(PATIENCE * 6);
    expect(reloads).toBe(2);
    // a yet newer build is offered as ever
    look('visible');
    const newer = newerBuildWaits();
    expect(fresh.getUpdateState()).toBe('ready');
    expect(newer.messages).toEqual([]);
  });

  it('offers a yet newer build found while stuck, and its tap reloads once', async () => {
    tapAndWaitOut(await openPage(old));
    const again = await openPage(old);
    const newer = newerBuildWaits();
    expect(again.getUpdateState()).toBe('ready');
    expect(sessionStorage).toHaveLength(0);
    look('hidden');
    look('visible');
    expect(newer.messages).toEqual([]);
    again.applyUpdate();
    expect(newer.messages).toEqual([SKIP]);
    takesOver();
    expect(reloads).toBe(2);
    expect(sessionStorage).toHaveLength(0);
  });

  it('reloads once more when the worker took over while the page was loading, before anyone listened', async () => {
    tapAndWaitOut(await openPage(old));
    registration.waiting = null;
    const again = await openPage(old);
    expect(reloads).toBe(2);
    expect(again.getUpdateState()).toBe('none');
    takesOver();
    await openPage(next);
    expect(reloads).toBe(2);
  });

  it('a reload of his own before the patience is up is stuck too, not offered again', async () => {
    const first = await openPage(old);
    first.applyUpdate();
    expect((await openPage(old)).getUpdateState()).toBe('stuck');
    expect(reloads).toBe(0);
  });
});

// The second window (mw-mr4xgrw.105): it shows 'Update ready', the first window's tap takes the build over, and this page hears
// of a new controller it never asked for, with nothing waiting any more. Its banner stayed and its tap did nothing.
describe('a second window whose build another window has taken over', () => {
  it('never reloads by itself, and its tap reloads once', async () => {
    const worker = registration.waiting!;
    const second = await openPage(OLD);
    expect(second.getUpdateState()).toBe('ready');
    takesOver();
    look('hidden');
    look('visible');
    vi.advanceTimersByTime(PATIENCE * 6);
    expect(reloads).toBe(0);
    expect(second.getUpdateState()).toBe('ready');

    second.applyUpdate();
    expect(reloads).toBe(1);
    expect(second.getUpdateState()).toBe('updating');
    second.applyUpdate();
    look('hidden');
    look('visible');
    vi.advanceTimersByTime(PATIENCE * 6);
    expect(reloads).toBe(1);
    expect(worker.messages).toEqual([]);
    expect(sessionStorage).toHaveLength(0);
  });

  it('its tap reloads once too when nothing waits and no controller change was heard', async () => {
    const second = await openPage(OLD);
    registration.waiting = null;
    second.applyUpdate();
    second.applyUpdate();
    expect(reloads).toBe(1);
    expect(sessionStorage).toHaveLength(0);
  });
});

describe('what the tap leaves behind', () => {
  it('nothing, when the worker takes over at once', async () => {
    const first = await openPage(OLD);
    first.applyUpdate();
    takesOver();
    expect(reloads).toBe(1);
    expect(sessionStorage).toHaveLength(0);
  });

  it('is cleared by a newer version that runs, and the build waiting behind that one is offered', async () => {
    tapAndWaitOut(await openPage(OLD));
    const newer = fakeWorker();
    registration.waiting = newer;
    const fresh = await openPage(NEW);
    expect(fresh.getUpdateState()).toBe('ready');
    expect(newer.messages).toEqual([]);
    expect(sessionStorage).toHaveLength(0);
    expect(reloads).toBe(1);
  });

  it('is kept while the page has no controller (a hard reload), and nothing reloads', async () => {
    tapAndWaitOut(await openPage(OLD));
    container.controller = null;
    expect((await openPage(OLD)).getUpdateState()).toBe('none');
    expect(reloads).toBe(1);
    container.controller = {};
    expect((await openPage(OLD)).getUpdateState()).toBe('stuck');
  });

  it('does not ask the news judge about the build he has already tapped', async () => {
    const judge = vi.fn(async () => true);
    const first = await openPage({ ...OLD, hasNewsSince: judge });
    await vi.advanceTimersByTimeAsync(0);
    tapAndWaitOut(first);
    const again = await openPage({ ...OLD, hasNewsSince: judge });
    await vi.advanceTimersByTimeAsync(0);
    expect(again.getUpdateState()).toBe('stuck');
    expect(judge).toHaveBeenCalledTimes(1);
  });

  it('stopping and starting again in the page that is stuck stays stuck', async () => {
    tapAndWaitOut(await openPage(OLD));
    const again = await openPage(OLD);
    opened!.updates.stop();
    expect(again.getUpdateState()).toBe('none');
    opened!.updates = again.startAppUpdates({ container, registration, reload: () => void reloads++ }, OLD);
    expect(again.getUpdateState()).toBe('stuck');
    expect(reloads).toBe(1);
  });
});

describe('storage that throws is lived with, and never makes a loop', () => {
  const refuse = () => {
    throw new DOMException('no storage', 'SecurityError');
  };
  const broken: Array<[string, () => void]> = [
    ['sessionStorage itself', () => vi.stubGlobal('sessionStorage', undefined)],
    ['getItem', () => void vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)],
    ['setItem', () => void vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)],
    ['removeItem', () => void vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse)],
  ];
  for (const [what, breakIt] of broken) {
    for (const [name, old, next] of [['a version', OLD, NEW], ['no version', undefined, undefined]] as const) {
      it(`${what}, with ${name}: one reload for the tap, at most one for the take-over`, async () => {
        breakIt();
        const first = await openPage(old);
        tapAndWaitOut(first);
        expect(reloads).toBe(1);
        await openPage(old);
        look('hidden');
        look('visible');
        vi.advanceTimersByTime(PATIENCE * 6);
        expect(reloads).toBe(1);
        takesOver();
        const afterTakeOver = reloads;
        expect(afterTakeOver).toBeLessThanOrEqual(2);
        // however often the app is opened after that, nothing more reloads
        for (let i = 0; i < 3; i++) await openPage(next);
        expect(reloads).toBe(afterTakeOver);
      });

      it(`${what}, with ${name}: a take-over missed while the page loaded makes no loop`, async () => {
        breakIt();
        tapAndWaitOut(await openPage(old));
        registration.waiting = null;
        for (let i = 0; i < 4; i++) await openPage(old);
        expect(reloads).toBeLessThanOrEqual(2);
      });
    }
  }
});
