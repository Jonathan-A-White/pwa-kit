# @pwa-kit/drag-select

Hold one item of a list, drag to another, and the run between them is picked; the list scrolls by itself under a finger
resting at its edge. Lifted from Lampas (`src/kit/drag-select/`, mw-fnvjof.17.418), where it picks a run of verses to copy.

It is built as Lego pieces: each piece does one thing, is usable alone, and the next is built from it. Nothing in it knows
what an item is (no verses, no clipboard): an item is "an element matching a selector, with a key", and what a picked
range means, and how it looks, are the app's. React 18 or later is an optional peer dependency, needed only by the hooks
in `react.ts`; the rest imports nothing at all, and a test (`tests/self-contained.test.ts`) fails the build if a file
reaches outside the folder.

<!-- toc -->

- [Install](#install)
- [Lego pieces](#lego-pieces)
  - [`rangeBetween`: the range](#rangebetween-the-range)
  - [`createHold`: hold or scroll](#createhold-hold-or-scroll)
  - [`edgeSpeed` and `createEdgeScroller`: the scroll at the edge](#edgespeed-and-createedgescroller-the-scroll-at-the-edge)
  - [`itemAt`, `orderOf`, `markItems`: the items on the page](#itemat-orderof-markitems-the-items-on-the-page)
  - [`bindHold`: the hold on a page](#bindhold-the-hold-on-a-page)
  - [`bindDragSelect` and `useDragSelect`: all of it](#binddragselect-and-usedragselect-all-of-it)
- [What stays with the app](#what-stays-with-the-app)
- [Tests](#tests)

<!-- /toc -->

## Install

From GitHub, by pinned commit (there is no registry; `prepare` builds the libraries on install). The repo's
[README](../../README.md#install) has the full SHA to pin and the npm 11 `allowScripts` note. This library is in pwa-kit
0.15.0 and later.

```bash
npm install github:Jonathan-A-White/pwa-kit#<full commit SHA>
```

## Lego pieces

Everything is imported from `pwa-kit/drag-select`.

| Piece | File | What it is | Needs |
| --- | --- | --- | --- |
| `rangeBetween` | `range.ts` | anchor + moving end over an ordered list | nothing |
| `createHold` | `hold.ts` | hold versus tap versus scroll versus drag, as a machine fed points and times | nothing |
| `edgeSpeed`, `createEdgeScroller` | `edgeScroll.ts` | speed by distance from the edge; moves a scroll box by it | a scroll box |
| `itemAt`, `orderOf`, `markItems` | `hit.ts` | the item under a point (or the nearest), the list's order, marking a run | the DOM |
| `bindHold` | `bindHold.ts` | `createHold` wired to a page's pointers, kept apart from the page's scroll | the DOM |
| `bindDragSelect` | `dragSelect.ts` | the pieces together: hold an item, drag to another | the DOM |
| `usePickedRange`, `useHoldGesture`, `useEdgeScroll`, `useDragSelect` | `react.ts` | a thin hook over each | React |

The examples below pick rows of a table.

### `rangeBetween`: the range

```ts
interface PickedRange<K> {
  anchor: K; end: K;       // as dragged
  first: K; last: K;       // in list order
  keys: K[];               // first..last
  backward: boolean;       // end before anchor
}
function rangeBetween<K>(order: readonly K[], anchor: K, end: K): PickedRange<K> | null;
```

```ts
const rows = ['r1', 'r2', 'r3', 'r4', 'r5'];
const down = rangeBetween(rows, 'r2', 'r4');
// down.keys: ['r2','r3','r4'], backward: false
const up = rangeBetween(rows, 'r4', 'r2');
// up.keys: the same three, backward: true
```

It is null when either end is not in the list. `sameRange(a, b)` says whether two ranges hold the same items from the same anchor.

### `createHold`: hold or scroll

```ts
interface HoldOptions { holdMs: number; slopPx: number }   // 500, 10 (HOLD_DEFAULTS)
type HoldSignal = 'none' | 'scroll' | 'tap' | 'hold' | 'drag' | 'move' | 'release' | 'drop';
interface Hold {
  phase(): 'idle' | 'pending' | 'held' | 'dragging';
  down(point: Point, at: number): void;
  move(point: Point): HoldSignal;   // 'scroll' before the hold, 'drag' then 'move' after it
  tick(at: number): HoldSignal;     // 'hold' once holdMs has passed
  shift(): HoldSignal;              // the list moved under a still finger
  up(): HoldSignal;                 // 'tap' or 'release'
  cancel(): HoldSignal;             // 'drop' after a hold
}
```

```ts
const hold = createHold({ holdMs: 400 });
hold.down({ x: 10, y: 200 }, performance.now());
// 400 ms later, the finger still within 10 px:
hold.tick(performance.now());      // 'hold'
hold.move({ x: 10, y: 260 });      // 'drag'
```

A pure machine: it sets no timer and reads no clock. A finger that moves before the hold has taken is scrolling the page,
and the machine lets go for that press; once the hold has taken, moving is a drag, never a scroll.

### `edgeSpeed` and `createEdgeScroller`: the scroll at the edge

```ts
interface EdgeOptions { zonePx: number; minSpeed: number; maxSpeed: number }   // 72, 90, 900 (EDGE_DEFAULTS)
function edgeSpeed(y: number, top: number, bottom: number, options?: Partial<EdgeOptions>): number;   // px a second; negative is up
function createEdgeScroller(box: ScrollBox, options?: Partial<EdgeOptions> & {
  onScroll?: () => void;                         // the box moved
  onLimit?: (edge: 'start' | 'end') => void;     // it ran out: add items there if you can
}): { point(y: number | null, allow?: { up: boolean; down: boolean }): void; stop(): void };
```

```ts
const scroller = createEdgeScroller(tableBody, {
  onLimit: (edge) => edge === 'end' && loadMoreRows(),
});
tableBody.onpointermove = (e) => scroller.point(e.clientY);
tableBody.onpointerup = () => scroller.stop();
```

### `itemAt`, `orderOf`, `markItems`: the items on the page

```ts
function itemAt(root: Element, selector: string, x: number, y: number, within?: Bounds): Element | null;
function orderOf<K>(root: Element, selector: string, keyOf: (el: Element) => K | null): K[];
function markItems<K>(root: Element, selector: string, keyOf: (el: Element) => K | null,
  keys: ReadonlySet<K> | null, attribute?: string): void;   // 'data-picked' by default
```

```ts
const idOf = (el: Element) => el.getAttribute('data-row');
const row = itemAt(tbody, '[data-row]', e.clientX, e.clientY);
const order = orderOf(tbody, '[data-row]', idOf);
markItems(tbody, '[data-row]', idOf, new Set(['r2', 'r3']));
// CSS: [data-picked] { background: lightyellow }
```

### `bindHold`: the hold on a page

```ts
function bindHold(root: HTMLElement, options: Partial<HoldOptions> & {
  handle: string;                                        // where a hold may begin
  onHold?: (handle: Element, at: Point) => boolean | void;   // false refuses it
  onDrag?: (at: Point, from: Point) => void;
  onRelease?: (moved: boolean) => void;
  onDrop?: (moved: boolean) => void;
}): { shift(): boolean; point(): Point | null; start(): Point | null; unbind(): void };
```

```ts
const bound = bindHold(list, {
  handle: '[data-grip]',
  onHold: (grip) => grip.classList.add('lifted'),
  onRelease: () => list.querySelector('.lifted')?.classList.remove('lifted'),
});
```

One listener on `root` hears a press begin on any handle, so a long list costs one listener and handles may come and go.
Once the hold has taken, the browser's own scroll and text selection are held off until the finger lifts.

### `bindDragSelect` and `useDragSelect`: all of it

```ts
interface DragSelectOptions<K> extends Partial<HoldOptions> {
  handle: string;                       // '[data-grip]'
  item: string;                         // '[data-row]'
  keyOf: (el: Element) => K | null;
  scroller?: HTMLElement;               // the root by default
  edge?: Partial<EdgeOptions>;
  onHold?: (anchor: K) => void;
  onChange?: (range: PickedRange<K>) => void;
  onPoint?: (at: Point) => void;
  onRelease?: (range: PickedRange<K>, moved: boolean) => void;
  onDrop?: (moved: boolean) => void;
  onLimit?: (edge: 'start' | 'end') => void;
}
function bindDragSelect<K>(root: HTMLElement, options: DragSelectOptions<K>): () => void;   // returns unbind
function useDragSelect<K>(root: HTMLElement | null, options: DragSelectOptions<K> | null): void;
```

```tsx
const [picked, setPicked] = useState<string[]>([]);
useDragSelect<string>(tbody, {
  handle: '[data-grip]', item: '[data-row]',
  keyOf: (el) => el.getAttribute('data-row'),
  onChange: (range) => setPicked(range.keys),
  onRelease: (range) => archiveRows(range.keys),
});
```

`root` is an element held in state (a callback ref), so the hook binds when it appears. The selectors and the thresholds
are read when it binds; the handlers are always those of the latest render. The other hooks follow the same rule:
`usePickedRange(order)` (an anchor and a moving end: `begin`, `extend`, `clear`), `useHoldGesture(root, options)` and
`useEdgeScroll(box, options)`.

## What stays with the app

What an item is, where a hold may begin, what a picked range means (a copy, an archive, a share), how it looks (a
stylesheet over `[data-picked]`, or any mark the app draws), and loading more items at an end (`onLimit`).

## Tests

`jsdom` has no layout, so the tests give each row its box and the scroll box its `scrollTop` by hand and send real pointer
events; the edge scroller takes an injected frame clock. See `tests/`.
