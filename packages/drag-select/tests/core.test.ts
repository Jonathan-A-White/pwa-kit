// @vitest-environment node
// the framework-free core of drag-select: the range from an anchor and an end in both
// directions, the edge scroll's speed by the finger's distance from the edge, and the thresholds that tell a hold from a scroll and a drag from a hold.
// The items here are rows of a table, not verses: the kit knows nothing of the Bible.
import { describe, expect, it } from 'vitest';
import { createEdgeScroller, createHold, edgeSpeed, EDGE_DEFAULTS, HOLD_DEFAULTS, rangeBetween, sameRange, zoneOf, type ScrollBox } from '../src/index.js';

const ROWS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'];

describe('rangeBetween: an anchor and a moving end over an ordered list', () => {
  it('runs forward from the anchor to an end after it', () => {
    expect(rangeBetween(ROWS, 'r2', 'r5')).toEqual({ anchor: 'r2', end: 'r5', first: 'r2', last: 'r5', keys: ['r2', 'r3', 'r4', 'r5'], backward: false });
  });

  it('runs backward to an end before the anchor: the anchor is then the last item', () => {
    expect(rangeBetween(ROWS, 'r5', 'r2')).toEqual({ anchor: 'r5', end: 'r2', first: 'r2', last: 'r5', keys: ['r2', 'r3', 'r4', 'r5'], backward: true });
  });

  it('is the anchor alone when the end is the anchor', () => {
    expect(rangeBetween(ROWS, 'r3', 'r3')).toEqual({ anchor: 'r3', end: 'r3', first: 'r3', last: 'r3', keys: ['r3'], backward: false });
  });

  it('is null when the anchor or the end is not in the list', () => {
    expect(rangeBetween(ROWS, 'r9', 'r2')).toBeNull();
    expect(rangeBetween(ROWS, 'r2', 'r9')).toBeNull();
  });

  it('takes any key: numbers, and a list that grew at its end keeps the same anchor', () => {
    expect(rangeBetween([10, 20, 30], 30, 10)?.keys).toEqual([10, 20, 30]);
    expect(rangeBetween([...ROWS, 'r7', 'r8'], 'r5', 'r8')?.keys).toEqual(['r5', 'r6', 'r7', 'r8']);
  });

  it('sameRange tells a range that changed from one that did not', () => {
    expect(sameRange(rangeBetween(ROWS, 'r2', 'r4'), rangeBetween(ROWS, 'r2', 'r4'))).toBe(true);
    expect(sameRange(rangeBetween(ROWS, 'r2', 'r4'), rangeBetween(ROWS, 'r2', 'r5'))).toBe(false);
    expect(sameRange(rangeBetween(ROWS, 'r2', 'r4'), rangeBetween(ROWS, 'r4', 'r2'))).toBe(false);
    expect(sameRange(null, rangeBetween(ROWS, 'r2', 'r4'))).toBe(false);
    expect(sameRange(null, null)).toBe(true);
  });
});

describe('createHold: a hold, a tap, a scroll and a drag', () => {
  const { holdMs, slopPx } = HOLD_DEFAULTS;

  it('the defaults are half a second and 10 px', () => {
    expect(HOLD_DEFAULTS).toEqual({ holdMs: 500, slopPx: 10 });
  });

  it('a finger that stays inside the slop for holdMs is a hold, not a moment before', () => {
    const hold = createHold();
    hold.down({ x: 100, y: 100 }, 1000);
    expect(hold.move({ x: 100 + slopPx, y: 100 })).toBe('none');
    expect(hold.tick(1000 + holdMs - 1)).toBe('none');
    expect(hold.phase()).toBe('pending');
    expect(hold.tick(1000 + holdMs)).toBe('hold');
    expect(hold.phase()).toBe('held');
    // the hold is said once
    expect(hold.tick(1000 + holdMs + 50)).toBe('none');
  });

  it('a finger that leaves the slop before the hold takes is scrolling the page: the press is let go for good', () => {
    const hold = createHold();
    hold.down({ x: 100, y: 100 }, 0);
    expect(hold.move({ x: 100, y: 100 + slopPx + 1 })).toBe('scroll');
    expect(hold.phase()).toBe('idle');
    expect(hold.tick(holdMs)).toBe('none');
    expect(hold.move({ x: 100, y: 300 })).toBe('none');
    expect(hold.up()).toBe('none');
  });

  it('a finger that lifts before the hold takes is a tap', () => {
    const hold = createHold();
    hold.down({ x: 5, y: 5 }, 0);
    expect(hold.up()).toBe('tap');
    expect(hold.phase()).toBe('idle');
  });

  it('after the hold, a move inside the slop is nothing; past it the drag begins, and every later move is a move', () => {
    const hold = createHold();
    hold.down({ x: 100, y: 100 }, 0);
    hold.tick(holdMs);
    expect(hold.move({ x: 100, y: 100 + slopPx })).toBe('none');
    expect(hold.moved()).toBe(false);
    expect(hold.move({ x: 100, y: 100 + slopPx + 1 })).toBe('drag');
    expect(hold.phase()).toBe('dragging');
    // back inside the slop it is still a drag: once a drag, never a plain hold again
    expect(hold.move({ x: 100, y: 100 })).toBe('move');
    expect(hold.moved()).toBe(true);
    expect(hold.point()).toEqual({ x: 100, y: 100 });
    expect(hold.start()).toEqual({ x: 100, y: 100 });
  });

  it('a release after a hold says so, moved or not; a press taken away after the hold is a drop', () => {
    const plain = createHold();
    plain.down({ x: 0, y: 0 }, 0);
    plain.tick(holdMs);
    expect(plain.up()).toBe('release');
    const lost = createHold();
    lost.down({ x: 0, y: 0 }, 0);
    lost.tick(holdMs);
    expect(lost.cancel()).toBe('drop');
    const early = createHold();
    early.down({ x: 0, y: 0 }, 0);
    expect(early.cancel()).toBe('none');
  });

  it('the page moving under a held finger makes the hold a drag (shift)', () => {
    const hold = createHold();
    hold.down({ x: 0, y: 0 }, 0);
    expect(hold.shift()).toBe('none');
    hold.tick(holdMs);
    expect(hold.shift()).toBe('drag');
    expect(hold.moved()).toBe(true);
    expect(hold.shift()).toBe('move');
  });

  it('takes its own thresholds', () => {
    const hold = createHold({ holdMs: 200, slopPx: 4 });
    hold.down({ x: 0, y: 0 }, 0);
    expect(hold.tick(199)).toBe('none');
    expect(hold.tick(200)).toBe('hold');
    expect(hold.move({ x: 0, y: 5 })).toBe('drag');
  });
});

describe('edgeSpeed: the scroll speed by the finger\'s distance from the edge', () => {
  const top = 100;
  const bottom = 700;
  const { zonePx, minSpeed, maxSpeed } = EDGE_DEFAULTS;

  it('is 0 between the zones', () => {
    expect(edgeSpeed(400, top, bottom)).toBe(0);
    expect(edgeSpeed(top + zonePx, top, bottom)).toBe(0);
    expect(edgeSpeed(bottom - zonePx, top, bottom)).toBe(0);
  });

  it('creeps just inside the bottom zone and runs at the edge and past it', () => {
    expect(edgeSpeed(bottom - zonePx + 1, top, bottom)).toBeGreaterThanOrEqual(minSpeed);
    expect(edgeSpeed(bottom - zonePx + 1, top, bottom)).toBeLessThan(minSpeed + 5);
    expect(edgeSpeed(bottom, top, bottom)).toBe(maxSpeed);
    expect(edgeSpeed(bottom + 200, top, bottom)).toBe(maxSpeed);
  });

  it('grows with the square of the depth: half way in is a quarter of the way from the least to the most', () => {
    expect(edgeSpeed(bottom - zonePx / 2, top, bottom)).toBeCloseTo(minSpeed + (maxSpeed - minSpeed) / 4, 5);
  });

  it('is the same upward at the top, negative', () => {
    expect(edgeSpeed(top + zonePx / 2, top, bottom)).toBeCloseTo(-(minSpeed + (maxSpeed - minSpeed) / 4), 5);
    expect(edgeSpeed(top, top, bottom)).toBe(-maxSpeed);
    expect(edgeSpeed(top - 50, top, bottom)).toBe(-maxSpeed);
  });

  it('never gets faster as the finger moves away from the edge', () => {
    let before = Infinity;
    for (let y = bottom; y >= bottom - zonePx; y -= 4) {
      const speed = edgeSpeed(y, top, bottom);
      expect(speed).toBeLessThanOrEqual(before);
      before = speed;
    }
  });

  it('a short box has shorter zones (a quarter of it), so its middle never scrolls; a box of no height never scrolls', () => {
    expect(zoneOf(0, 120, zonePx)).toBe(30);
    expect(edgeSpeed(60, 0, 120)).toBe(0);
    expect(edgeSpeed(119, 0, 120)).toBeGreaterThan(0);
    expect(edgeSpeed(0, 0, 0)).toBe(0);
  });

  it('takes its own zone and speeds', () => {
    expect(edgeSpeed(700, 100, 700, { zonePx: 40, minSpeed: 10, maxSpeed: 100 })).toBe(100);
    expect(edgeSpeed(661, 100, 700, { zonePx: 40, minSpeed: 10, maxSpeed: 100 })).toBeLessThan(11);
  });
});

describe('createEdgeScroller: the box moved by the speed, a frame at a time', () => {
  /** A scroll box 600 px tall holding 2000 px, and a frame clock the test steps by hand. */
  function rig(height = 2000) {
    const box = { scrollTop: 500, scrollHeight: height, clientHeight: 600, getBoundingClientRect: () => ({ top: 100, bottom: 700 }) };
    const clamped: ScrollBox = {
      get scrollTop() {
        return box.scrollTop;
      },
      set scrollTop(v: number) {
        box.scrollTop = Math.max(0, Math.min(v, box.scrollHeight - box.clientHeight));
      },
      get scrollHeight() {
        return box.scrollHeight;
      },
      clientHeight: 600,
      getBoundingClientRect: box.getBoundingClientRect,
    };
    let queued: ((at: number) => void) | null = null;
    let now = 0;
    const scrolls: number[] = [];
    const limits: string[] = [];
    const scroller = createEdgeScroller(clamped, {
      frame: (step) => {
        queued = step;
        return 1;
      },
      cancelFrame: () => {
        queued = null;
      },
      onScroll: () => scrolls.push(box.scrollTop),
      onLimit: (edge) => limits.push(edge),
    });
    const run = (frames: number, ms = 16) => {
      for (let i = 0; i < frames && queued; i++) {
        const step = queued;
        queued = null;
        now += ms;
        step(now);
      }
    };
    return { box, scroller, run, scrolls, limits, waiting: () => queued !== null };
  }

  it('scrolls down while the finger rests at the bottom edge, at about the speed asked, and stops when the finger leaves the zone', () => {
    const { box, scroller, run, scrolls, waiting } = rig();
    scroller.point(700);
    run(63);
    // about a second at maxSpeed (900 px/s): 62 frames of 16 ms after the first
    expect(box.scrollTop - 500).toBeGreaterThan(800);
    expect(box.scrollTop - 500).toBeLessThan(950);
    expect(scrolls.length).toBeGreaterThan(50);
    scroller.point(400);
    expect(waiting()).toBe(false);
    const rested = box.scrollTop;
    run(10);
    expect(box.scrollTop).toBe(rested);
  });

  it('scrolls up at the top edge', () => {
    const { box, scroller, run } = rig();
    scroller.point(100);
    run(20);
    expect(box.scrollTop).toBeLessThan(500);
  });

  it('does not scroll a way the finger has not moved towards', () => {
    const { box, scroller, run, waiting } = rig();
    scroller.point(700, { up: true, down: false });
    expect(waiting()).toBe(false);
    run(20);
    expect(box.scrollTop).toBe(500);
    scroller.point(700, { up: true, down: true });
    run(20);
    expect(box.scrollTop).toBeGreaterThan(500);
  });

  it('says once that the box has run out, goes on when the box grows, and says it again at the new end', () => {
    const { box, scroller, run, limits } = rig(1200);
    scroller.point(700);
    run(80);
    expect(box.scrollTop).toBe(600);
    expect(limits).toEqual(['end']);
    run(40);
    expect(limits).toEqual(['end']);
    // the caller added items: the scroll goes on into them
    box.scrollHeight = 1500;
    run(80);
    expect(box.scrollTop).toBe(900);
    expect(limits).toEqual(['end', 'end']);
  });

  it('a frame that came late moves the text no further than 50 ms of scroll', () => {
    const { box, scroller, run } = rig();
    scroller.point(700);
    run(1);
    const before = box.scrollTop;
    run(1, 2000);
    expect(box.scrollTop - before).toBeLessThanOrEqual(45);
  });

  it('stop() ends it', () => {
    const { box, scroller, run, waiting } = rig();
    scroller.point(700);
    run(5);
    scroller.stop();
    expect(waiting()).toBe(false);
    const rested = box.scrollTop;
    run(5);
    expect(box.scrollTop).toBe(rested);
  });
});
