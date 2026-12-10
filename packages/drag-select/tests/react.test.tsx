// @vitest-environment jsdom
// the thin React hooks of drag-select: each binds its piece for as long as the component lives and
// calls the handlers of the latest render. The list is rows of a table.
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDragSelect, useEdgeScroll, useHoldGesture, usePickedRange } from '../src/index.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pointer = (target: EventTarget, type: string, y: number) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 5, clientY: y, button: 0 });
  Object.assign(event, { pointerId: 1 });
  target.dispatchEvent(event);
};

describe('usePickedRange', () => {
  it('is null until begun, runs from the anchor to the end either way, and clears', () => {
    const rows = ['r1', 'r2', 'r3', 'r4'];
    const { result } = renderHook(() => usePickedRange(rows));
    expect(result.current.range).toBeNull();
    act(() => result.current.begin('r3'));
    expect(result.current.range?.keys).toEqual(['r3']);
    act(() => result.current.extend('r1'));
    expect(result.current.range).toMatchObject({ first: 'r1', last: 'r3', backward: true });
    act(() => result.current.extend('r4'));
    expect(result.current.range?.keys).toEqual(['r3', 'r4']);
    act(() => result.current.clear());
    expect(result.current.range).toBeNull();
  });
});

function Table({ onPicked, onHeld }: { onPicked: (keys: string[], label: string) => void; onHeld?: () => void }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [label, setLabel] = useState('first');
  useDragSelect<string>(root, {
    handle: '[data-grip]',
    item: '[data-row]',
    keyOf: (el) => el.getAttribute('data-row'),
    onHold: () => setLabel('second'),
    // the handler of the latest render is the one called: it sees the label the hold set
    onRelease: (range) => onPicked(range.keys, label),
  });
  useHoldGesture(root, onHeld ? { handle: '[data-grip]', onHold: onHeld } : null);
  return (
    <div ref={setRoot}>
      <div data-row="r1">
        <button data-grip>grip</button>
      </div>
    </div>
  );
}

describe('useDragSelect and useHoldGesture', () => {
  it('bind to the element once it is there, call the latest handlers, and unbind when the component goes', () => {
    vi.useFakeTimers();
    const picked: [string[], string][] = [];
    const held = vi.fn();
    const { container, unmount } = render(<Table onPicked={(keys, label) => picked.push([keys, label])} onHeld={held} />);
    const grip = container.querySelector('[data-grip]')!;
    pointer(grip, 'pointerdown', 10);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(held).toHaveBeenCalledTimes(1);
    act(() => pointer(window, 'pointerup', 10));
    expect(picked).toEqual([[['r1'], 'second']]);
    unmount();
    pointer(grip, 'pointerdown', 10);
    vi.advanceTimersByTime(500);
    pointer(window, 'pointerup', 10);
    expect(picked).toHaveLength(1);
    expect(held).toHaveBeenCalledTimes(1);
  });

  it('a hook given null options binds nothing, and the one beside it still works', () => {
    vi.useFakeTimers();
    const picked: string[][] = [];
    const { container } = render(<Table onPicked={(keys) => picked.push(keys)} />);
    pointer(container.querySelector('[data-grip]')!, 'pointerdown', 10);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    act(() => pointer(window, 'pointerup', 10));
    // the drag-select is bound (its options are given); the bare hold, given null, is not, and nothing throws
    expect(picked).toEqual([['r1']]);
  });
});

describe('useEdgeScroll', () => {
  it('gives a scroller that moves the box while a finger rests at its edge, and stops with the component', () => {
    vi.useFakeTimers();
    const box = document.createElement('div');
    let top = 0;
    Object.defineProperty(box, 'scrollTop', { get: () => top, set: (v: number) => (top = Math.max(0, v)) });
    box.getBoundingClientRect = () => ({ top: 0, bottom: 400, left: 0, right: 300, x: 0, y: 0, width: 300, height: 400, toJSON: () => ({}) });
    const moved = vi.fn();
    const { result, unmount } = renderHook(() => useEdgeScroll(box, { maxSpeed: 500, onScroll: moved }));
    result.current.point(399);
    vi.advanceTimersByTime(400);
    expect(top).toBeGreaterThan(100);
    expect(moved).toHaveBeenCalled();
    unmount();
    const rested = top;
    vi.advanceTimersByTime(400);
    expect(top).toBe(rested);
  });
});
