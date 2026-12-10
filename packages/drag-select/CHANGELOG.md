# Changelog: @pwa-kit/drag-select

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

## 0.1.0 (2026-12-10)

- New: `pwa-kit/drag-select`: hold one item of a list, drag to another, and the run between them is picked; the list scrolls under a
  finger resting at its edge. Lifted unchanged in behaviour from Lampas's `src/kit/drag-select/` (mw-fnvjof.17.418, at 125915833a5f)
  (mw-fnvjof.17.421). Lego pieces: `rangeBetween`, `sameRange`; `createHold`; `edgeSpeed`, `createEdgeScroller`; `itemAt`, `orderOf`,
  `markItems`; `bindHold`; `bindDragSelect`; and the hooks `usePickedRange`, `useHoldGesture`, `useEdgeScroll`, `useDragSelect`.
  Nothing in it knows what an item is; React is an optional peer, needed by the hooks alone.
