// @pwa-kit/drag-select, hit.ts: which of the caller's items is under a point, and marking a run of them. DOM only; no framework.

/** How far `v` is outside the span from `low` to `high` (0 inside it). */
const outside = (v: number, low: number, high: number): number => (v < low ? low - v : v > high ? v - high : 0);

/** A box on the screen, as getBoundingClientRect gives it. */
export interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The item (an element of `root` matching `selector`) at the point, or the nearest one when the point is on none (a heading, a margin, the gap between two
 * blocks): nearest by height first, then across. An item that wraps over several lines (an inline run of text) is each of its line boxes. Whatever lies over
 * the items (a toast, a pinned bar) is looked through. With `within` (the box the items scroll in), an item no part of which is inside it is never the nearest:
 * what is scrolled out of sight, or on another page of a paged box, is not picked. Null only when no item has a box to find.
 */
export function itemAt(root: Element, selector: string, x: number, y: number, within?: Bounds): Element | null {
  const doc = root.ownerDocument;
  if (typeof doc.elementsFromPoint === 'function') {
    for (const el of doc.elementsFromPoint(x, y)) {
      if (!root.contains(el)) continue;
      const item = el.closest(selector);
      if (item && root.contains(item)) return item;
    }
  }
  let best: Element | null = null;
  let bestDown = Infinity;
  let bestAcross = Infinity;
  for (const item of root.querySelectorAll(selector)) {
    for (const rect of item.getClientRects()) {
      if (rect.width === 0 && rect.height === 0) continue;
      if (within && (rect.bottom <= within.top || rect.top >= within.bottom || rect.right <= within.left || rect.left >= within.right)) continue;
      const down = outside(y, rect.top, rect.bottom);
      const across = outside(x, rect.left, rect.right);
      if (down < bestDown || (down === bestDown && across < bestAcross)) {
        best = item;
        bestDown = down;
        bestAcross = across;
      }
    }
  }
  return best;
}

/** The keys of every item of `root`, in the order the page draws them: the order a range runs in. */
export function orderOf<K>(root: Element, selector: string, keyOf: (el: Element) => K | null): K[] {
  const keys: K[] = [];
  for (const el of root.querySelectorAll(selector)) {
    const key = keyOf(el);
    if (key !== null) keys.push(key);
  }
  return keys;
}

/**
 * Marks the items whose key is in `keys` with `attribute` (and takes it off every other item): the caller's stylesheet draws the mark. The first and the last
 * marked item also carry `${attribute}-first` and `${attribute}-last`, for a stylesheet that rounds the ends. An empty or null `keys` clears every mark.
 */
export function markItems<K>(root: Element, selector: string, keyOf: (el: Element) => K | null, keys: ReadonlySet<K> | null, attribute = 'data-picked'): void {
  const items = Array.from(root.querySelectorAll(selector));
  const marked = items.filter((el) => {
    const key = keyOf(el);
    return keys !== null && key !== null && keys.has(key);
  });
  const picked = new Set(marked);
  // an attribute is written only where it changes, so a drag that grows by one item touches two elements, not the whole list
  const set = (el: Element, name: string, on: boolean) => {
    if (on === el.hasAttribute(name)) return;
    if (on) el.setAttribute(name, '');
    else el.removeAttribute(name);
  };
  for (const el of items) {
    set(el, attribute, picked.has(el));
    set(el, `${attribute}-first`, el === marked[0]);
    set(el, `${attribute}-last`, el === marked[marked.length - 1]);
  }
}
