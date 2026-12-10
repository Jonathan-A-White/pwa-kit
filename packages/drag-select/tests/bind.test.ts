// @vitest-environment jsdom
// drag-select bound to a page: the pieces put together over a list that is not the Bible, ten rows of a table
// 40 px tall in a box 200 px tall. jsdom has no layout, so each row is given its box by hand and the box its scrollTop; the pointers are real events on the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindDragSelect, bindHold, itemAt, markItems, orderOf, type PickedRange } from '../src/index.js';

const ROW_PX = 40;
const BOX = { left: 0, right: 300, top: 100, bottom: 300 };

/** A scroll box of `rows` rows, each with a handle; the rows' boxes follow the box's scrollTop. */
function table(rows = 10) {
  const root = document.createElement('div');
  let scrollTop = 0;
  Object.defineProperty(root, 'scrollTop', {
    configurable: true,
    get: () => scrollTop,
    set: (v: number) => {
      scrollTop = Math.max(0, Math.min(v, root.querySelectorAll('[data-row]').length * ROW_PX - (BOX.bottom - BOX.top)));
    },
  });
  Object.defineProperty(root, 'scrollHeight', { configurable: true, get: () => root.querySelectorAll('[data-row]').length * ROW_PX });
  root.getBoundingClientRect = () => ({ ...BOX, x: 0, y: BOX.top, width: 300, height: 200, toJSON: () => ({}) });
  const add = (id: string) => {
    const row = document.createElement('div');
    row.dataset.row = id;
    row.innerHTML = '<button data-handle>≡</button><span>cell</span>';
    const at = () => {
      const i = Array.from(root.querySelectorAll('[data-row]')).indexOf(row);
      const top = BOX.top + i * ROW_PX - scrollTop;
      return { left: 0, right: 300, top, bottom: top + ROW_PX, x: 0, y: top, width: 300, height: ROW_PX, toJSON: () => ({}) };
    };
    row.getClientRects = () => [at()] as unknown as DOMRectList;
    root.append(row);
  };
  for (let i = 1; i <= rows; i++) add(`r${i}`);
  document.body.append(root);
  const handle = (id: string) => root.querySelector<HTMLElement>(`[data-row="${id}"] [data-handle]`)!;
  /** The middle of a row, where it is on the screen now. */
  const yOf = (id: string) => BOX.top + (Array.from(root.querySelectorAll<HTMLElement>('[data-row]')).findIndex((r) => r.dataset.row === id) + 0.5) * ROW_PX - scrollTop;
  return { root, add, handle, yOf };
}

const pointer = (target: EventTarget, type: string, x: number, y: number, more: Record<string, unknown> = {}) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.assign(event, { pointerId: 1 }, more);
  target.dispatchEvent(event);
  return event;
};
const keyOf = (el: Element) => (el as HTMLElement).dataset.row ?? null;

describe('itemAt, orderOf and markItems', () => {
  afterEach(() => document.body.replaceChildren());

  it('finds the row at a point, the nearest row for a point on none, and never a row scrolled out of the box', () => {
    const { root } = table();
    expect(keyOf(itemAt(root, '[data-row]', 10, 100 + 2.5 * ROW_PX)!)).toBe('r3');
    // above the first row: the first row is the nearest
    expect(keyOf(itemAt(root, '[data-row]', 10, 20)!)).toBe('r1');
    // far below: the last row by distance, but with the box given, the last row that shows in it
    expect(keyOf(itemAt(root, '[data-row]', 10, 2000)!)).toBe('r10');
    expect(keyOf(itemAt(root, '[data-row]', 10, 2000, BOX)!)).toBe('r5');
    expect(itemAt(document.createElement('div'), '[data-row]', 0, 0)).toBeNull();
  });

  it('reads the order off the page, and marks a run of rows with its ends', () => {
    const { root } = table(5);
    expect(orderOf(root, '[data-row]', keyOf)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    markItems(root, '[data-row]', keyOf, new Set(['r2', 'r3', 'r4']));
    const marked = (name: string) => Array.from(root.querySelectorAll<HTMLElement>(`[${name}]`)).map((el) => el.dataset.row);
    expect(marked('data-picked')).toEqual(['r2', 'r3', 'r4']);
    expect(marked('data-picked-first')).toEqual(['r2']);
    expect(marked('data-picked-last')).toEqual(['r4']);
    markItems(root, '[data-row]', keyOf, new Set(['r4']), 'data-picked');
    expect(marked('data-picked')).toEqual(['r4']);
    expect(marked('data-picked-first')).toEqual(['r4']);
    markItems(root, '[data-row]', keyOf, null);
    expect(marked('data-picked')).toEqual([]);
    expect(marked('data-picked-last')).toEqual([]);
  });
});

describe('bindDragSelect: hold a row, drag to another', () => {
  let heard: { holds: string[]; changes: PickedRange<string>[]; releases: { keys: string[]; moved: boolean }[]; drops: number; limits: string[] };
  let unbind: () => void;
  let rig: ReturnType<typeof table>;

  beforeEach(() => {
    vi.useFakeTimers();
    heard = { holds: [], changes: [], releases: [], drops: 0, limits: [] };
    rig = table();
    unbind = bindDragSelect<string>(rig.root, {
      handle: '[data-handle]',
      item: '[data-row]',
      keyOf,
      onHold: (anchor) => heard.holds.push(anchor),
      onChange: (range) => heard.changes.push(range),
      onRelease: (range, moved) => heard.releases.push({ keys: range.keys, moved }),
      onDrop: () => (heard.drops += 1),
      onLimit: (edge) => heard.limits.push(edge),
    });
  });
  afterEach(() => {
    unbind();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  const down = (id: string) => pointer(rig.handle(id), 'pointerdown', 10, rig.yOf(id));
  const move = (y: number, x = 10) => pointer(window, 'pointermove', x, y);
  const up = () => pointer(window, 'pointerup', 10, 0);

  it('an option given as undefined is the default: the hold still takes half a second', () => {
    unbind();
    unbind = bindDragSelect<string>(rig.root, { handle: '[data-handle]', item: '[data-row]', keyOf, holdMs: undefined, slopPx: undefined, edge: { zonePx: undefined }, onHold: (anchor) => heard.holds.push(anchor) });
    down('r2');
    vi.advanceTimersByTime(499);
    expect(heard.holds).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(heard.holds).toEqual(['r2']);
    up();
  });

  it('a hold then a release without moving is a plain hold on that row', () => {
    down('r2');
    vi.advanceTimersByTime(499);
    expect(heard.holds).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(heard.holds).toEqual(['r2']);
    up();
    expect(heard.releases).toEqual([{ keys: ['r2'], moved: false }]);
    expect(heard.changes).toEqual([]);
  });

  it('a drag down grows the range from the held row, and the release gives it', () => {
    down('r2');
    vi.advanceTimersByTime(500);
    move(rig.yOf('r3'));
    move(rig.yOf('r4'));
    expect(heard.changes.map((r) => r.keys)).toEqual([['r2', 'r3'], ['r2', 'r3', 'r4']]);
    expect(heard.changes[1]).toMatchObject({ anchor: 'r2', end: 'r4', backward: false });
    up();
    expect(heard.releases).toEqual([{ keys: ['r2', 'r3', 'r4'], moved: true }]);
  });

  it('a drag up makes the held row the last of the range; back on the held row it is that row alone, still a drag', () => {
    down('r4');
    vi.advanceTimersByTime(500);
    move(rig.yOf('r2'));
    expect(heard.changes.at(-1)).toMatchObject({ first: 'r2', last: 'r4', anchor: 'r4', backward: true });
    move(rig.yOf('r4') + 12);
    expect(heard.changes.at(-1)?.keys).toEqual(['r4']);
    up();
    expect(heard.releases).toEqual([{ keys: ['r4'], moved: true }]);
  });

  it('a finger that moves before the hold takes is the page\'s scroll: nothing is held, nothing picked', () => {
    down('r2');
    vi.advanceTimersByTime(200);
    move(rig.yOf('r2') + 30);
    vi.advanceTimersByTime(1000);
    move(rig.yOf('r5'));
    up();
    expect(heard).toEqual({ holds: [], changes: [], releases: [], drops: 0, limits: [] });
  });

  it('a tap, and a press that begins off a handle, are not ours', () => {
    down('r2');
    vi.advanceTimersByTime(100);
    up();
    pointer(rig.root.querySelector('[data-row="r3"] span')!, 'pointerdown', 10, rig.yOf('r3'));
    vi.advanceTimersByTime(1000);
    up();
    expect(heard.holds).toEqual([]);
    expect(heard.releases).toEqual([]);
  });

  it('takes the touchmove of a held finger so the page does not scroll, and leaves it alone before the hold', () => {
    down('r2');
    const early = new Event('touchmove', { bubbles: true, cancelable: true });
    rig.handle('r2').dispatchEvent(early);
    expect(early.defaultPrevented).toBe(false);
    vi.advanceTimersByTime(500);
    const held = new Event('touchmove', { bubbles: true, cancelable: true });
    rig.handle('r2').dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);
    up();
    const after = new Event('touchmove', { bubbles: true, cancelable: true });
    rig.handle('r2').dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it('the click that ends a hold taps nothing; a later click does', () => {
    const clicks: string[] = [];
    rig.root.addEventListener('click', () => clicks.push('click'));
    down('r2');
    vi.advanceTimersByTime(500);
    up();
    rig.handle('r2').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(clicks).toEqual([]);
    rig.handle('r2').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(clicks).toEqual(['click']);
  });

  it('a finger resting at the bottom edge scrolls the box and the range grows with no further move; at the end it asks for more, and goes on into rows that are added', () => {
    down('r2');
    vi.advanceTimersByTime(500);
    move(BOX.bottom - 2);
    expect(heard.changes.at(-1)?.last).toBe('r5');
    vi.advanceTimersByTime(600);
    expect(rig.root.scrollTop).toBe(200);
    expect(heard.changes.at(-1)?.last).toBe('r10');
    expect(heard.limits).toEqual(['end']);
    for (const id of ['r11', 'r12', 'r13']) rig.add(id);
    vi.advanceTimersByTime(600);
    expect(heard.changes.at(-1)?.last).toBe('r13');
    expect(heard.limits).toEqual(['end', 'end']);
    up();
    expect(heard.releases[0].keys).toHaveLength(12);
  });

  it('a hold that begins near the bottom edge does not scroll by resting there, nor by moving away from the edge', () => {
    rig.root.scrollTop = 40;
    down('r6');
    expect(rig.yOf('r6')).toBeGreaterThan(BOX.bottom - 50);
    vi.advanceTimersByTime(500);
    vi.advanceTimersByTime(500);
    move(rig.yOf('r6') - 14);
    vi.advanceTimersByTime(500);
    expect(rig.root.scrollTop).toBe(40);
    up();
  });

  it('the page scrolling under a held finger that does not move makes the row now under it the end', () => {
    down('r2');
    vi.advanceTimersByTime(500);
    rig.root.scrollTop = 80;
    rig.root.dispatchEvent(new Event('scroll'));
    expect(heard.changes.at(-1)?.keys).toEqual(['r2', 'r3', 'r4']);
    up();
    expect(heard.releases).toEqual([{ keys: ['r2', 'r3', 'r4'], moved: true }]);
  });

  it('a press taken away after the hold is a drop, and a second finger does not end a hold', () => {
    down('r2');
    vi.advanceTimersByTime(500);
    pointer(rig.handle('r5'), 'pointerdown', 10, rig.yOf('r5'), { pointerId: 2, isPrimary: false });
    pointer(window, 'pointermove', 10, rig.yOf('r7'), { pointerId: 2 });
    expect(heard.changes).toEqual([]);
    pointer(window, 'pointercancel', 10, 0);
    expect(heard.drops).toBe(1);
    expect(heard.releases).toEqual([]);
  });
});

describe('bindHold alone', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('says the hold, each move of the drag with where it began, and the release; a refused hold lets the press go', () => {
    vi.useFakeTimers();
    const { root, handle, yOf } = table(3);
    const heard: string[] = [];
    let refuse = false;
    const bound = bindHold(root, {
      handle: '[data-handle]',
      holdMs: 300,
      slopPx: 5,
      onHold: (el) => {
        heard.push(`hold ${(el.closest('[data-row]') as HTMLElement).dataset.row}`);
        return !refuse;
      },
      onDrag: (at, from) => heard.push(`drag ${at.y - from.y}`),
      onRelease: (moved) => heard.push(`release ${moved}`),
    });
    pointer(handle('r1'), 'pointerdown', 10, yOf('r1'));
    vi.advanceTimersByTime(300);
    expect(bound.point()).toEqual({ x: 10, y: yOf('r1') });
    pointer(window, 'pointermove', 10, yOf('r1') + 5);
    pointer(window, 'pointermove', 10, yOf('r1') + 6);
    pointer(window, 'pointerup', 10, 0);
    expect(heard).toEqual(['hold r1', 'drag 6', 'release true']);
    expect(bound.point()).toBeNull();
    refuse = true;
    pointer(handle('r2'), 'pointerdown', 10, yOf('r2'));
    vi.advanceTimersByTime(300);
    pointer(window, 'pointerup', 10, 0);
    expect(heard).toEqual(['hold r1', 'drag 6', 'release true', 'hold r2']);
    bound.unbind();
  });
});
