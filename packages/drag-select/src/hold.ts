// @pwa-kit/drag-select, hold.ts: telling a hold from a tap and from a scroll, and a drag from a hold. Pure: a small machine fed points and times; it sets no timer and reads no clock.
//
//   idle --down--> pending --(holdMs with the finger inside slopPx)--> held --(the finger leaves slopPx)--> dragging
//                     |  the finger leaves slopPx first: 'scroll' (the page's, not ours)        |               |
//                     |  the finger lifts first: 'tap'                                           +--- up: 'release' (moved or not)
//
// A finger that moves before the hold has taken is scrolling the page: the machine lets go and never comes back for that press. Once the hold has taken, the
// press is ours until it ends: moving is a drag, never a scroll.

export interface HoldOptions {
  /** how long the finger must stay down, in ms */
  holdMs: number;
  /** how far it may wander meanwhile, and how far it must move afterwards to count as a drag, in px */
  slopPx: number;
}

export const HOLD_DEFAULTS: HoldOptions = { holdMs: 500, slopPx: 10 };

export type HoldPhase = 'idle' | 'pending' | 'held' | 'dragging';

/** What an input made of the press: nothing; the page's scroll; a tap; the hold taking; the first move of a drag; a later move; the finger lifting after a hold; the press lost. */
export type HoldSignal = 'none' | 'scroll' | 'tap' | 'hold' | 'drag' | 'move' | 'release' | 'drop';

export interface Point {
  x: number;
  y: number;
}

export interface Hold {
  phase(): HoldPhase;
  /** where the press began */
  start(): Point;
  /** where the finger was last seen */
  point(): Point;
  /** whether the finger has left the slop since the hold took (a release then ends a drag, not a plain hold) */
  moved(): boolean;
  down(point: Point, at: number): void;
  move(point: Point): HoldSignal;
  /** the clock has reached `at`: 'hold' the first time the press has lasted holdMs */
  tick(at: number): HoldSignal;
  /** the items moved under a finger that did not (the page scrolled by other means): a held press becomes a drag */
  shift(): HoldSignal;
  up(): HoldSignal;
  cancel(): HoldSignal;
}

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export function createHold(options: Partial<HoldOptions> = {}): Hold {
  // an option given as undefined is the default, not undefined
  const holdMs = options.holdMs ?? HOLD_DEFAULTS.holdMs;
  const slopPx = options.slopPx ?? HOLD_DEFAULTS.slopPx;
  let phase: HoldPhase = 'idle';
  let from: Point = { x: 0, y: 0 };
  let last: Point = { x: 0, y: 0 };
  let downAt = 0;
  const end = (signal: HoldSignal): HoldSignal => {
    phase = 'idle';
    return signal;
  };
  return {
    phase: () => phase,
    start: () => from,
    point: () => last,
    moved: () => phase === 'dragging',
    down(point, at) {
      phase = 'pending';
      from = point;
      last = point;
      downAt = at;
    },
    move(point) {
      if (phase === 'idle') return 'none';
      last = point;
      if (phase === 'pending') return far(point, from) > slopPx ? end('scroll') : 'none';
      if (phase === 'dragging') return 'move';
      if (far(point, from) <= slopPx) return 'none';
      phase = 'dragging';
      return 'drag';
    },
    tick(at) {
      if (phase !== 'pending' || at - downAt < holdMs) return 'none';
      phase = 'held';
      return 'hold';
    },
    shift() {
      if (phase !== 'held') return phase === 'dragging' ? 'move' : 'none';
      phase = 'dragging';
      return 'drag';
    },
    up() {
      if (phase === 'idle') return 'none';
      return end(phase === 'pending' ? 'tap' : 'release');
    },
    cancel() {
      if (phase === 'idle') return 'none';
      return end(phase === 'pending' ? 'none' : 'drop');
    },
  };
}
