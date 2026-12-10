// @pwa-kit/drag-select, bindHold.ts: the hold machine (hold.ts) wired to a page's pointers. DOM only; no framework.
// One listener on `root` hears a press begin on any of its handles (a selector), so a long list costs one listener, and the handles may come and go.
//
// How a hold is kept apart from the page's own scroll: touch-action cannot change once a finger is down, so the press's handle is given a touchmove listener
// that is not passive as the finger lands. Until the hold takes it does nothing and the page scrolls as ever (the machine then lets the press go). Once the
// hold has taken it calls preventDefault on every touchmove, so the browser never starts a scroll and the pointer events keep coming until the finger lifts.
import { createHold, HOLD_DEFAULTS, type HoldOptions, type Point } from './hold.js';

export interface BindHoldOptions extends Partial<HoldOptions> {
  /** where a hold may begin: a selector for elements inside the root. A press anywhere else is not ours. */
  handle: string;
  /** the finger has stayed on `handle` for holdMs. Return false to refuse the hold (the press is then let go). */
  onHold?: (handle: Element, at: Point) => boolean | void;
  /** the finger moved after the hold took, past the slop: each move of the drag */
  onDrag?: (at: Point, from: Point) => void;
  /** the finger lifted after a hold; `moved` says whether it was a drag */
  onRelease?: (moved: boolean) => void;
  /** the press was taken away after the hold took (the browser cancelled it) */
  onDrop?: (moved: boolean) => void;
}

export interface BoundHold {
  /** the items moved under a finger that did not: a held press is now a drag. True when a press is held or dragging. */
  shift(): boolean;
  /** where the finger is, while a hold is live; null otherwise */
  point(): Point | null;
  /** where the press began, while a hold is live */
  start(): Point | null;
  unbind(): void;
}

/** A click that the end of a hold sends is dropped if it comes within this (the hold was not a tap). */
const CLICK_GUARD_MS = 400;

export function bindHold(root: HTMLElement, options: BindHoldOptions): BoundHold {
  const holdMs = options.holdMs ?? HOLD_DEFAULTS.holdMs;
  const hold = createHold({ holdMs, slopPx: options.slopPx ?? HOLD_DEFAULTS.slopPx });
  let press: { id: number; handle: Element; timer: ReturnType<typeof setTimeout> } | null = null;
  let guardUntil = 0;
  const live = (): boolean => hold.phase() === 'held' || hold.phase() === 'dragging';
  const at = (e: PointerEvent): Point => ({ x: e.clientX || 0, y: e.clientY || 0 });
  const onTouchMove = (e: Event) => {
    if (live() && e.cancelable) e.preventDefault();
  };
  const onSelectStart = (e: Event) => {
    if (live()) e.preventDefault();
  };
  function finish() {
    if (!press) return;
    clearTimeout(press.timer);
    press.handle.removeEventListener('touchmove', onTouchMove);
    press = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    root.ownerDocument.removeEventListener('selectstart', onSelectStart);
  }
  function onMove(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return;
    const signal = hold.move(at(e));
    if (signal === 'scroll') finish();
    else if (signal === 'drag' || signal === 'move') options.onDrag?.(hold.point(), hold.start());
  }
  function onUp(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return;
    const moved = hold.moved();
    const signal = hold.up();
    finish();
    if (signal !== 'release') return;
    guardUntil = Date.now() + CLICK_GUARD_MS;
    options.onRelease?.(moved);
  }
  function onCancel(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return;
    const moved = hold.moved();
    const signal = hold.cancel();
    finish();
    if (signal === 'drop') options.onDrop?.(moved);
  }
  const onDown = (e: PointerEvent) => {
    if (press) {
      // a second finger: before the hold has taken it is the page's (a pinch, a two-finger scroll); after, the first finger's hold goes on
      if (hold.phase() === 'pending') {
        hold.cancel();
        finish();
      }
      return;
    }
    if ((e.button ?? 0) !== 0 || e.isPrimary === false) return;
    const handle = e.target instanceof Element ? e.target.closest(options.handle) : null;
    if (!handle || !root.contains(handle)) return;
    const downAt = Date.now();
    hold.down(at(e), downAt);
    const timer = setTimeout(() => {
      // the timer is the clock: it stands for holdMs having passed
      if (!press || hold.tick(downAt + holdMs) !== 'hold') return;
      if (options.onHold?.(press.handle, hold.point()) === false) {
        hold.cancel();
        finish();
      }
    }, holdMs);
    press = { id: e.pointerId, handle, timer };
    handle.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    root.ownerDocument.addEventListener('selectstart', onSelectStart);
  };
  // the phone's callout menu never rises over a press on a handle
  const onContextMenu = (e: Event) => {
    if (press) e.preventDefault();
  };
  // the click that ends a hold taps nothing
  const onClick = (e: Event) => {
    if (Date.now() > guardUntil) return;
    guardUntil = 0;
    e.preventDefault();
    e.stopPropagation();
  };
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('contextmenu', onContextMenu);
  root.addEventListener('click', onClick, true);
  return {
    shift() {
      if (!press || !live()) return false;
      hold.shift();
      return true;
    },
    point: () => (press && live() ? hold.point() : null),
    start: () => (press && live() ? hold.start() : null),
    unbind() {
      const wasLive = live();
      const moved = hold.moved();
      hold.cancel();
      finish();
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('contextmenu', onContextMenu);
      root.removeEventListener('click', onClick, true);
      if (wasLive) options.onDrop?.(moved);
    },
  };
}
