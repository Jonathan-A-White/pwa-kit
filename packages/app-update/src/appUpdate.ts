// The update state machine for a PWA. A new build waits behind the one in control until the person taps: the app's banner
// shows while a worker is waiting (useUpdateState), the tap (applyUpdate) posts {type:'SKIP_WAITING'} to it (the app's
// service worker skips waiting and, on activate, claims the windows) and the page reloads ONCE when the controller
// changes, only if the person asked: a first install claiming the page, or another tab's update, never reloads this one.
// If the new build has not taken over within TAKE_OVER_PATIENCE_MS the page reloads anyway, so an update never hangs on
// 'Updating…'. Another window's tap can take the offered build over while this page is open: nothing waits any more, the
// banner stays, and its tap reloads this page once, never by itself (mw-mr4xgrw.105). The app also asks the browser whether
// there is a new build on start, on return to the foreground and every 30 minutes, so a phone that keeps the app open for
// days still finds out.
//
// Optionally (the options' hasNewsSince, which may answer now or later) a waiting build with nothing new in it is never
// offered: it takes over quietly at start-up, or when the app is hidden, never while the person uses it. The page then
// reloads, at start-up or while hidden; a take-over that landed while the person was looking reloads at the next hide, so the
// page does not run the old build under the new worker until the next cold start. A take-over that did not happen is asked
// for again at the next hide. When the judge cannot answer (it rejects, says nothing, or has not settled within
// NEWS_ANSWER_LIMIT_MS) the build is offered, and what it says later is not heard.
//
// The browser holds the new worker back while the old one still has an event in flight, whatever the new one was told. The
// patience's reload then opens the old build with the same worker still waiting. So the tap is remembered in the session
// storage: a page that opens after it does not offer that build again. It is 'stuck': it tells the worker again by itself, now
// and at each hide, and reloads once when the worker takes over (mw-mr4xgrw.100).
// Lifted from Postern's appUpdate.ts at 0.8.26; the quiet take-over follows Lampas's appUpdate.ts at 0.1.326.
import { useSyncExternalStore } from 'react';

/** How often a running app asks whether a newer build is up. */
export const UPDATE_CHECK_EVERY_MS = 30 * 60_000;

/** How long a tap waits for the new worker to take over before the page reloads anyway. */
export const TAKE_OVER_PATIENCE_MS = 10_000;

/** How long the news judge's promise may take to settle before the build is offered; a later answer changes nothing. */
export const NEWS_ANSWER_LIMIT_MS = 30_000;

/** Where a tap is remembered across a reload; the value is the version that ran when it was made. */
const TAPPED_KEY = 'pwa-kit:app-update:tapped';

/**
 * `'none'`: nothing to say. `'ready'`: a build waits for the tap. `'updating'`: tapped, and the page is about to reload.
 * `'stuck'`: tapped before this page opened, and the old worker still holds the new one back: nothing to tap, closing the app
 * and opening it again finishes the update.
 */
export type UpdateState = 'none' | 'ready' | 'updating' | 'stuck';

export interface WorkerLike {
  state: ServiceWorkerState;
  postMessage(message: unknown): void;
  addEventListener(type: 'statechange', listener: () => void): void;
}

export interface UpdateContainer {
  controller: unknown;
  addEventListener(type: 'controllerchange', listener: () => void): void;
  removeEventListener(type: 'controllerchange', listener: () => void): void;
}

export interface UpdateRegistration {
  waiting: WorkerLike | null;
  installing: WorkerLike | null;
  update(): Promise<unknown>;
  addEventListener(type: 'updatefound', listener: () => void): void;
  removeEventListener(type: 'updatefound', listener: () => void): void;
}

export interface AppUpdateOptions {
  /** The running build's version, handed to `hasNewsSince`. */
  version?: string;
  /**
   * Whether the app's changelog has news for the person since `version`, now or as a promise (the app may read the waiting
   * build's changelog fresh from the server). Given, a waiting build for which it says false is never offered: it takes over
   * quietly at start-up, or when the app is hidden, and the page reloads at start-up or while hidden (at the next hide if the
   * take-over landed while the person was looking). A rejection, a throw, an answer that is not a boolean or a promise still
   * unsettled after 30 s means the news cannot be judged: the build is offered, never taken over quietly, whatever the promise
   * says later. Asked once per waiting build. Not given, the quiet take-over is off and every waiting build is offered.
   */
  hasNewsSince?: (version: string) => boolean | Promise<boolean>;
}

export interface AppUpdates {
  /** Tells the waiting worker to take over; the page reloads once it has, or at once when another window's tap already did. */
  apply(): void;
  /** Asks the browser now whether a newer build is up. */
  checkNow(): void;
  stop(): void;
}

let state: UpdateState = 'none';
let active: AppUpdates | undefined;
// The tap in the storage, if any, was made in this page: only a page opened after it is stuck.
let tappedHere = false;
const listeners = new Set<() => void>();

function setState(next: UpdateState): void {
  if (state === next) return;
  state = next;
  for (const listener of [...listeners]) listener();
}

// The storage may be missing, full or refused: then the tap is not remembered, and the build is offered again.
function rememberTap(version: string): void {
  tappedHere = true;
  try {
    sessionStorage.setItem(TAPPED_KEY, version);
  } catch {
    // not remembered
  }
}

/** The version that ran when an earlier page's tap was made, or null when there was none. */
function tapLeftBehind(): string | null {
  if (tappedHere) return null;
  try {
    return sessionStorage.getItem(TAPPED_KEY);
  } catch {
    return null;
  }
}

/** Whether the tap is truly forgotten: a page that reloads on finding one must not find it again. */
function forgetTap(): boolean {
  try {
    sessionStorage.removeItem(TAPPED_KEY);
    return sessionStorage.getItem(TAPPED_KEY) === null;
  } catch {
    return false;
  }
}

/** The banner's current state, for code outside React. */
export function getUpdateState(): UpdateState {
  return state;
}

/** The banner's state: nothing waiting, a build ready to take, the tap made and the worker taking over, or the worker held back. */
export function useUpdateState(): UpdateState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => state,
  );
}

/** The tap on the banner. */
export function applyUpdate(): void {
  active?.apply();
}

/** Watches `registration` for a waiting worker and looks for a newer build now, on return to the foreground and every 30 minutes. */
export function startAppUpdates(
  deps: { container: UpdateContainer; registration: UpdateRegistration; reload: () => void },
  options: AppUpdateOptions = {},
): AppUpdates {
  const { container, registration, reload } = deps;
  const { version = '', hasNewsSince } = options;
  active?.stop();
  let asked = false;
  let patience: ReturnType<typeof setTimeout> | undefined;
  let giveUpAt = 0;
  let stopped = false;
  // A build with nothing new: the worker that is to take over quietly, and whether the page reloads once it has.
  let quiet: WorkerLike | undefined;
  let quietAsked: 'start-up' | 'hidden' | undefined;
  // A quiet take-over landed while the person used the app: the page reloads the next time it is hidden.
  let reloadWhenHidden = false;
  // The worker the news judge was asked about, never asked twice.
  let judged: WorkerLike | undefined;
  // The limit on the judge's promise for that worker.
  let judging: ReturnType<typeof setTimeout> | undefined;
  const atStart = registration.waiting;
  // The worker a tap in an earlier page was for, still held back by the old one.
  let stuck: WorkerLike | undefined;

  const hidden = () => document.visibilityState === 'hidden';

  const takeOverQuietly = () => {
    const worker = quiet;
    if (!worker) return;
    // No longer waiting: it took over (or was replaced), so there is nothing left to ask for.
    if (registration.waiting !== worker) {
      quiet = undefined;
      return;
    }
    // At start-up (the worker was already waiting when the app opened) or hidden: never while the person uses it.
    const atStartUp = worker === atStart && !hidden();
    if (!atStartUp && !hidden()) return;
    // `quiet` stays until the worker has left the waiting place: a take-over that did not happen is asked for at the next hide.
    quietAsked = atStartUp ? 'start-up' : 'hidden';
    worker.postMessage({ type: 'SKIP_WAITING' });
  };

  const askStuckAgain = () => {
    if (stuck && registration.waiting === stuck) stuck.postMessage({ type: 'SKIP_WAITING' });
  };

  const offer = () => {
    if (state === 'none') setState('ready');
  };

  const decide = (worker: WorkerLike, news: unknown) => {
    if (stopped || registration.waiting !== worker) return;
    // Only a plain false is 'nothing new': anything the judge could not say is offered.
    if (news !== false) return offer();
    quiet = worker;
    takeOverQuietly();
  };

  const judge = (worker: WorkerLike) => {
    if (judged === worker) return;
    judged = worker;
    // The worker asked about before is waiting no more: its limit goes with it.
    clearTimeout(judging);
    if (!hasNewsSince) return offer();
    let answer: boolean | Promise<boolean>;
    try {
      answer = hasNewsSince(version);
    } catch {
      return offer();
    }
    if (typeof answer === 'object' && answer !== null && typeof answer.then === 'function') {
      // Once only, whichever comes first: the answer or the limit.
      let settled = false;
      const settle = (news: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(limit);
        decide(worker, news);
      };
      const limit = setTimeout(() => settle(undefined), NEWS_ANSWER_LIMIT_MS);
      judging = limit;
      answer.then(settle, () => settle(undefined));
    } else decide(worker, answer);
  };

  const syncWaiting = () => {
    const worker = registration.waiting;
    // The first worker ever has nothing to wait behind: it activates, and claims the page.
    if (worker && container.controller) {
      if (stuck && stuck !== worker) {
        // A yet newer build took the held one's place: his tap was not for this one.
        stuck = undefined;
        forgetTap();
        setState('none');
      }
      if (state === 'none' && !asked) judge(worker);
    } else if (!asked && !stuck) setState('none');
  };

  const onFound = () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') syncWaiting();
    });
  };

  // Once, whichever comes first: the new worker took control, or the patience ran out.
  const reloadOnce = () => {
    if (!asked) return;
    asked = false;
    clearTimeout(patience);
    reload();
  };
  const onControllerChange = () => {
    if (quietAsked) {
      // A quiet take-over reloads only out of sight: the person may have come back since the worker was told.
      const mode = quietAsked;
      quietAsked = undefined;
      if (mode === 'start-up' || hidden()) reload();
      else reloadWhenHidden = true;
      return;
    }
    if (stuck) {
      stuck = undefined;
      forgetTap();
      setState('none');
      reload();
      return;
    }
    if (asked) forgetTap();
    reloadOnce();
  };

  const checkNow = () => {
    // Offline, or the server is down: the next check tries again.
    void Promise.resolve(registration.update()).catch(() => undefined);
  };
  const onVisibility = () => {
    if (hidden()) {
      if (reloadWhenHidden) {
        reloadWhenHidden = false;
        reload();
      } else {
        askStuckAgain();
        takeOverQuietly();
      }
      return;
    }
    if (document.visibilityState !== 'visible') return;
    // A backgrounded tab's timer can sleep past its time: on return, an overdue update reloads now.
    if (asked && Date.now() >= giveUpAt) reloadOnce();
    checkNow();
  };

  // A tap made before this page opened. Another version runs now: the new build is in, and the tap is done with. The same one:
  // the worker is still held back, or it took over while this page was loading, before anyone listened.
  let missedTakeOver = false;
  const tapped = tapLeftBehind();
  if (tapped !== null && tapped !== version) forgetTap();
  else if (tapped !== null && container.controller) {
    if (atStart) {
      stuck = atStart;
      setState('stuck');
      askStuckAgain();
    } else missedTakeOver = forgetTap();
  }

  registration.addEventListener('updatefound', onFound);
  container.addEventListener('controllerchange', onControllerChange);
  document.addEventListener('visibilitychange', onVisibility);
  const every = setInterval(checkNow, UPDATE_CHECK_EVERY_MS);
  onFound();
  syncWaiting();
  checkNow();

  const updates: AppUpdates = {
    apply() {
      if (state !== 'ready') return;
      const worker = registration.waiting;
      if (!worker) {
        // Offered, and nothing waits any more: another window's tap took the build over. His tap reloads onto it, once.
        setState('updating');
        reload();
        return;
      }
      asked = true;
      rememberTap(version);
      setState('updating');
      worker.postMessage({ type: 'SKIP_WAITING' });
      clearTimeout(patience);
      giveUpAt = Date.now() + TAKE_OVER_PATIENCE_MS;
      patience = setTimeout(reloadOnce, TAKE_OVER_PATIENCE_MS);
    },
    checkNow,
    stop() {
      stopped = true;
      registration.removeEventListener('updatefound', onFound);
      container.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(every);
      clearTimeout(patience);
      clearTimeout(judging);
      if (active === updates) {
        active = undefined;
        asked = false;
        stuck = undefined;
        setState('none');
      }
    },
  };
  active = updates;
  if (missedTakeOver) reload();
  return updates;
}
