// @pwa-kit/drag-select, react.ts: a thin React hook over each piece. Nothing here decides anything: each hook binds the piece to an element for as long as the
// component lives, and always calls the handlers of the latest render.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bindHold, type BindHoldOptions } from './bindHold.js';
import { bindDragSelect, type DragSelectOptions } from './dragSelect.js';
import { createEdgeScroller, type EdgeOptions, type EdgeScroller, type EdgeScrollerOptions } from './edgeScroll.js';
import { rangeBetween, type PickedRange } from './range.js';

/** The latest value, readable from a listener bound once. */
function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** An anchor and a moving end over `order`: `begin` sets the anchor, `extend` the other end, `clear` forgets both. The range is null until begun. */
export function usePickedRange<K>(order: readonly K[]): { range: PickedRange<K> | null; begin: (anchor: K) => void; extend: (end: K) => void; clear: () => void } {
  const [ends, setEnds] = useState<{ anchor: K; end: K } | null>(null);
  const range = useMemo(() => (ends ? rangeBetween(order, ends.anchor, ends.end) : null), [order, ends]);
  const begin = useCallback((anchor: K) => setEnds({ anchor, end: anchor }), []);
  const extend = useCallback((end: K) => setEnds((now) => (now ? { anchor: now.anchor, end } : now)), []);
  const clear = useCallback(() => setEnds(null), []);
  return { range, begin, extend, clear };
}

/** The hold (bindHold) on `root` while it is given and `options` is not null. (Named for the gesture: a shorter name would be taken by a hold-to-talk hook in an app that has one.) */
export function useHoldGesture(root: HTMLElement | null, options: BindHoldOptions | null): void {
  const latest = useLatest(options);
  const on = options !== null;
  const handle = options?.handle;
  const holdMs = options?.holdMs;
  const slopPx = options?.slopPx;
  useEffect(() => {
    if (!root || !on || handle === undefined) return;
    const bound = bindHold(root, {
      handle,
      holdMs,
      slopPx,
      onHold: (el, at) => latest.current?.onHold?.(el, at),
      onDrag: (at, from) => latest.current?.onDrag?.(at, from),
      onRelease: (moved) => latest.current?.onRelease?.(moved),
      onDrop: (moved) => latest.current?.onDrop?.(moved),
    });
    return bound.unbind;
  }, [root, on, handle, holdMs, slopPx, latest]);
}

/** An edge scroller (createEdgeScroller) for `box`: call `point(y)` as the finger moves and `stop()` when it lifts. It stops by itself when the component goes. */
export function useEdgeScroll(box: HTMLElement | null, options: EdgeScrollerOptions = {}): EdgeScroller {
  const latest = useLatest(options);
  const { zonePx, minSpeed, maxSpeed } = options;
  const scroller = useRef<EdgeScroller | null>(null);
  useEffect(() => {
    if (!box) return;
    const edge: Partial<EdgeOptions> = { ...(zonePx === undefined ? {} : { zonePx }), ...(minSpeed === undefined ? {} : { minSpeed }), ...(maxSpeed === undefined ? {} : { maxSpeed }) };
    const made = createEdgeScroller(box, { ...edge, onScroll: () => latest.current.onScroll?.(), onLimit: (at) => latest.current.onLimit?.(at) });
    scroller.current = made;
    return () => {
      made.stop();
      scroller.current = null;
    };
  }, [box, zonePx, minSpeed, maxSpeed, latest]);
  return useMemo(() => ({ point: (y, allow) => scroller.current?.point(y, allow), stop: () => scroller.current?.stop() }), []);
}

/** Hold an item of `root` and drag to another (bindDragSelect), while `root` is given and `options` is not null. The selectors and the thresholds are read when it binds; the handlers are always the latest. */
export function useDragSelect<K>(root: HTMLElement | null, options: DragSelectOptions<K> | null): void {
  const latest = useLatest(options);
  const on = options !== null;
  const handle = options?.handle;
  const item = options?.item;
  const holdMs = options?.holdMs;
  const slopPx = options?.slopPx;
  const scroller = options?.scroller;
  useEffect(() => {
    if (!root || !on || handle === undefined || item === undefined) return;
    return bindDragSelect<K>(root, {
      handle,
      item,
      holdMs,
      slopPx,
      scroller,
      edge: latest.current?.edge,
      keyOf: (el) => latest.current?.keyOf(el) ?? null,
      onHold: (anchor) => latest.current?.onHold?.(anchor),
      onChange: (range) => latest.current?.onChange?.(range),
      onPoint: (at) => latest.current?.onPoint?.(at),
      onRelease: (range, moved) => latest.current?.onRelease?.(range, moved),
      onDrop: (moved) => latest.current?.onDrop?.(moved),
      onLimit: (edge) => latest.current?.onLimit?.(edge),
    });
  }, [root, on, handle, item, holdMs, slopPx, scroller, latest]);
}
