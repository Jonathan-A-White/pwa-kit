// @pwa-kit/drag-select, range.ts: the range between an anchor and a moving end over an ordered list of items. Pure: no DOM, no framework.
// The caller gives the order (keys of its own: row ids, 'section:line', anything comparable by ===); the range is the same whichever way it was dragged.

/** A run of the caller's items: `anchor` is the one first held, `end` the one the finger is on; `first` and `last` are the same two in list order. */
export interface PickedRange<K> {
  anchor: K;
  end: K;
  first: K;
  last: K;
  /** every key from `first` to `last`, in list order */
  keys: K[];
  /** the end is before the anchor: he dragged up the list */
  backward: boolean;
}

/** The range from `anchor` to `end` in `order`, either way round. Null when either is not in the list. */
export function rangeBetween<K>(order: readonly K[], anchor: K, end: K): PickedRange<K> | null {
  const a = order.indexOf(anchor);
  const b = order.indexOf(end);
  if (a < 0 || b < 0) return null;
  const from = Math.min(a, b);
  const to = Math.max(a, b);
  return { anchor, end, first: order[from], last: order[to], keys: order.slice(from, to + 1), backward: b < a };
}

/** Whether two ranges hold the same items from the same anchor. */
export function sameRange<K>(a: PickedRange<K> | null, b: PickedRange<K> | null): boolean {
  if (a === null || b === null) return a === b;
  return a.anchor === b.anchor && a.end === b.end && a.keys.length === b.keys.length;
}
