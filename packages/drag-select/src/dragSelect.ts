// @pwa-kit/drag-select, dragSelect.ts: hold an item, drag to another, and the run between them is picked: the three pieces put together. DOM only; no framework.
//   bindHold (bindHold.ts)        the hold that begins it, kept apart from the page's scroll
//   itemAt, orderOf (hit.ts)      which item the finger is on, and the list's order as the page draws it
//   rangeBetween (range.ts)       the run from the held item to that one, either way
//   createEdgeScroller            the box scrolls while the finger rests near its top or bottom, and the range follows
// The caller owns the items (any elements matching `item`, keyed by `keyOf`), what a picked range means, and how it looks (hit.ts markItems is one way).
import { bindHold } from './bindHold.js';
import { createEdgeScroller, type EdgeOptions } from './edgeScroll.js';
import { HOLD_DEFAULTS, type HoldOptions, type Point } from './hold.js';
import { itemAt, orderOf } from './hit.js';
import { rangeBetween, sameRange, type PickedRange } from './range.js';

export interface DragSelectOptions<K> extends Partial<HoldOptions> {
  /** where a hold may begin, inside an item: '[data-row-handle]' */
  handle: string;
  /** the items: '[data-row]' */
  item: string;
  /** an item's key (a row id, 'section:line'); null for an element that is not to be picked */
  keyOf: (el: Element) => K | null;
  /** the box that scrolls the items; the root itself by default */
  scroller?: HTMLElement;
  edge?: Partial<EdgeOptions>;
  /** the hold took on this item: it is the anchor, and so far the whole range */
  onHold?: (anchor: K) => void;
  /** the range changed while the finger is down (never called for the anchor alone before the first move) */
  onChange?: (range: PickedRange<K>) => void;
  /** the finger moved during a drag: for a label that keeps out from under it */
  onPoint?: (at: Point) => void;
  /** the finger lifted: the range it leaves, and whether it ever moved (false: a plain hold) */
  onRelease?: (range: PickedRange<K>, moved: boolean) => void;
  /** the press was lost after the hold took; nothing is picked beyond what onHold was told */
  onDrop?: (moved: boolean) => void;
  /** the finger rests at an edge and the box has no more to scroll: the caller may add items at that end ('start' above, 'end' below), and the scroll goes on into them */
  onLimit?: (edge: 'start' | 'end') => void;
}

const clamp = (v: number, low: number, high: number): number => Math.min(Math.max(v, low), Math.max(low, high));

/** Binds the gesture to `root` (the element that holds the items); returns the function that unbinds it. */
export function bindDragSelect<K>(root: HTMLElement, options: DragSelectOptions<K>): () => void {
  const slop = options.slopPx ?? HOLD_DEFAULTS.slopPx;
  const box = options.scroller ?? root;
  let anchor: K | null = null;
  let range: PickedRange<K> | null = null;
  const under = (at: Point): K | null => {
    const rect = box.getBoundingClientRect();
    // a finger past the box (over a bar, off the screen) picks what is at the box's edge
    const el = itemAt(root, options.item, clamp(at.x, rect.left + 1, rect.right - 1), clamp(at.y, rect.top + 1, rect.bottom - 1), rect);
    return el ? options.keyOf(el) : null;
  };
  /** The range from the anchor to the item now under the finger; tells the caller when it changed. */
  const follow = () => {
    const at = bound.point();
    if (anchor === null || !at) return;
    const end = under(at);
    if (end === null) return;
    const next = rangeBetween(orderOf(root, options.item, options.keyOf), anchor, end);
    if (!next || sameRange(next, range)) return;
    range = next;
    options.onChange?.(next);
  };
  const scroller = createEdgeScroller(box, { ...options.edge, onScroll: follow, onLimit: (edge) => options.onLimit?.(edge) });
  const end = () => {
    scroller.stop();
    anchor = null;
    range = null;
  };
  const bound = bindHold(root, {
    handle: options.handle,
    holdMs: options.holdMs,
    slopPx: options.slopPx,
    onHold: (handle) => {
      const item = handle.closest(options.item);
      const key = item && root.contains(item) ? options.keyOf(item) : null;
      if (key === null) return false;
      anchor = key;
      range = rangeBetween(orderOf(root, options.item, options.keyOf), key, key) ?? { anchor: key, end: key, first: key, last: key, keys: [key], backward: false };
      options.onHold?.(key);
      return true;
    },
    onDrag: (at, from) => {
      options.onPoint?.(at);
      follow();
      // the box scrolls only towards an edge the finger has moved towards: a hold that began near an edge does not start one by itself
      scroller.point(at.y, { up: at.y < from.y - slop, down: at.y > from.y + slop });
    },
    onRelease: (moved) => {
      const left = range;
      end();
      if (left) options.onRelease?.(left, moved);
    },
    onDrop: (moved) => {
      end();
      options.onDrop?.(moved);
    },
  });
  // the page scrolled under a finger that is holding (another finger moved it): what is under the finger is the end, just the same
  const onScroll = () => {
    const at = bound.point();
    if (anchor === null || !at) return;
    if (range && range.keys.length === 1 && under(at) === anchor) return;
    if (bound.shift()) follow();
  };
  box.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    box.removeEventListener('scroll', onScroll);
    bound.unbind();
    scroller.stop();
  };
}
