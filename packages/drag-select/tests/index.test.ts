// The entry point: what pwa-kit/drag-select exports, the pieces of the 'Lego pieces' table in the README.
import { describe, expect, it } from 'vitest';
import * as dragSelect from '../src/index.js';

describe('pwa-kit/drag-select', () => {
  it('exports the pieces: range, hold, edge scroll, hit, the two binders and the hooks', () => {
    expect(Object.keys(dragSelect).sort()).toEqual([
      'EDGE_DEFAULTS',
      'HOLD_DEFAULTS',
      'bindDragSelect',
      'bindHold',
      'createEdgeScroller',
      'createHold',
      'edgeSpeed',
      'itemAt',
      'markItems',
      'orderOf',
      'rangeBetween',
      'sameRange',
      'useDragSelect',
      'useEdgeScroll',
      'useHoldGesture',
      'usePickedRange',
      'zoneOf',
    ]);
  });
});
