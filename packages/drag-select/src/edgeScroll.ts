// @pwa-kit/drag-select, edgeScroll.ts: a box that scrolls by itself while a finger rests near its top or bottom edge.
// edgeSpeed is pure (the speed for a finger's height in the box); createEdgeScroller is the small driver that moves a scroll box by it, one animation frame at a time.

export interface EdgeOptions {
  /** how near an edge the finger must be, in px; never more than a quarter of the box */
  zonePx: number;
  /** the speed as the finger enters the zone, in px a second */
  minSpeed: number;
  /** the speed at the edge itself and beyond it, in px a second */
  maxSpeed: number;
}

/** A slow creep at the zone's inner line (about three lines of text a second), a screen in about a second at the edge. */
export const EDGE_DEFAULTS: EdgeOptions = { zonePx: 72, minSpeed: 90, maxSpeed: 900 };

/** The zone's depth for a box of this height. */
export const zoneOf = (top: number, bottom: number, zonePx: number): number => Math.max(0, Math.min(zonePx, (bottom - top) / 4));

/**
 * The scroll speed, in px a second, for a finger at height `y` over a box from `top` to `bottom`: negative scrolls up, positive down, 0 between the zones.
 * It grows with the square of how deep the finger is in the zone, so a finger just inside creeps and one at the edge (or past it) runs.
 */
export function edgeSpeed(y: number, top: number, bottom: number, options: Partial<EdgeOptions> = {}): number {
  const zonePx = options.zonePx ?? EDGE_DEFAULTS.zonePx;
  const minSpeed = options.minSpeed ?? EDGE_DEFAULTS.minSpeed;
  const maxSpeed = options.maxSpeed ?? EDGE_DEFAULTS.maxSpeed;
  const zone = zoneOf(top, bottom, zonePx);
  if (zone <= 0) return 0;
  const speed = (depth: number): number => minSpeed + (maxSpeed - minSpeed) * Math.min(1, depth) ** 2;
  if (y < top + zone) return -speed((top + zone - y) / zone);
  if (y > bottom - zone) return speed((y - (bottom - zone)) / zone);
  return 0;
}

/** The part of a scroll box the driver uses: an element, or anything with the same four members. */
export interface ScrollBox {
  scrollTop: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  getBoundingClientRect(): { top: number; bottom: number };
}

export interface EdgeScrollerOptions extends Partial<EdgeOptions> {
  /** the box moved: what is under the finger may have changed */
  onScroll?: () => void;
  /** the finger asks for more but the box is at its end ('start' the top, 'end' the bottom): the caller may add items there. Said once for each time the box runs out. */
  onLimit?: (edge: 'start' | 'end') => void;
  /** the frame clock, for a test: requestAnimationFrame and cancelAnimationFrame by default */
  frame?: (step: (at: number) => void) => number;
  cancelFrame?: (id: number) => void;
}

export interface EdgeScroller {
  /** The finger is at height `y` (null: it is gone). `allow` says which ways it may scroll: a finger that has not moved towards an edge does not start a scroll by resting near it. */
  point(y: number | null, allow?: { up: boolean; down: boolean }): void;
  stop(): void;
}

/** The longest step one frame may take, so a frame that came late does not throw the text. */
const MAX_FRAME_MS = 50;

export function createEdgeScroller(box: ScrollBox, options: EdgeScrollerOptions = {}): EdgeScroller {
  const frame = options.frame ?? ((step: (at: number) => void) => requestAnimationFrame(step));
  const cancelFrame = options.cancelFrame ?? ((id: number) => cancelAnimationFrame(id));
  let y: number | null = null;
  let allow = { up: true, down: true };
  let running: number | null = null;
  let before: number | null = null;
  // the scroll height at which the box last said it had run out, per edge: it says so again only once the box has grown or the finger has left and come back
  let limitAt: { start: number | null; end: number | null } = { start: null, end: null };
  // a part of a pixel not yet scrolled (scrollTop holds whole pixels on some screens)
  let owed = 0;
  const wanted = (): number => {
    if (y === null) return 0;
    const rect = box.getBoundingClientRect();
    const speed = edgeSpeed(y, rect.top, rect.bottom, options);
    if (speed < 0 && !allow.up) return 0;
    if (speed > 0 && !allow.down) return 0;
    return speed;
  };
  const halt = () => {
    if (running !== null) cancelFrame(running);
    running = null;
    before = null;
    owed = 0;
  };
  const step = (at: number) => {
    running = null;
    const speed = wanted();
    if (speed === 0) {
      before = null;
      limitAt = { start: null, end: null };
      return;
    }
    const elapsed = before === null ? 16 : Math.min(MAX_FRAME_MS, Math.max(0, at - before));
    before = at;
    owed += (speed * elapsed) / 1000;
    const whole = Math.trunc(owed);
    if (whole !== 0) {
      const was = box.scrollTop;
      box.scrollTop = was + whole;
      owed -= whole;
      if (box.scrollTop !== was) {
        options.onScroll?.();
      } else {
        owed = 0;
        const edge = speed < 0 ? 'start' : 'end';
        if (limitAt[edge] !== box.scrollHeight) {
          limitAt[edge] = box.scrollHeight;
          options.onLimit?.(edge);
        }
      }
    }
    running = frame(step);
  };
  return {
    point(at, may) {
      y = at;
      if (may) allow = may;
      if (wanted() === 0) {
        halt();
        limitAt = { start: null, end: null };
      } else if (running === null) {
        running = frame(step);
      }
    },
    stop() {
      y = null;
      halt();
      limitAt = { start: null, end: null };
    },
  };
}
