// @vitest-environment jsdom
// The app-wide same-control rule: a second click on the SAME control within the settle moment of the last click that went
// through does nothing, unless the control (or a group around it) carries data-repeat. Ported from Lampas's mw-t5shinh.8.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TAP_SETTLE_MS, startSameControlGuard, tapSettings } from '../src/index.js';

let stop: () => void = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  tapSettings.ms = TAP_SETTLE_MS;
  stop = startSameControlGuard();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  tapSettings.ms = TAP_SETTLE_MS;
  document.body.innerHTML = '';
});

function add<K extends keyof HTMLElementTagNameMap>(tag: K, onClick: (e: Event) => void, attrs: Record<string, string> = {}, parent: Element = document.body): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.addEventListener('click', onClick);
  parent.append(el);
  return el;
}

const click = (el: Element): void => {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
};

describe('startSameControlGuard', () => {
  it('runs a button once for two clicks 120 ms apart, and again for a click 500 ms later', () => {
    const act = vi.fn();
    const b = add('button', act);
    click(b);
    vi.advanceTimersByTime(120);
    click(b);
    expect(act).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    click(b);
    expect(act).toHaveBeenCalledTimes(2);
  });

  it('runs two different buttons clicked 120 ms apart both', () => {
    const a = vi.fn();
    const b = vi.fn();
    const first = add('button', a);
    const second = add('button', b);
    click(first);
    vi.advanceTimersByTime(120);
    click(second);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('takes both clicks while tapSettings.ms is 0, and reads it at each click', () => {
    const act = vi.fn();
    const b = add('button', act);
    tapSettings.ms = 0;
    click(b);
    vi.advanceTimersByTime(120);
    click(b);
    expect(act).toHaveBeenCalledTimes(2);
    tapSettings.ms = TAP_SETTLE_MS;
    vi.advanceTimersByTime(1000);
    click(b);
    vi.advanceTimersByTime(120);
    click(b);
    expect(act).toHaveBeenCalledTimes(3);
  });

  it('leaves a control marked data-repeat, and one inside a marked group, alone', () => {
    const act = vi.fn();
    const inside = vi.fn();
    const again = add('button', act, { 'data-repeat': '' });
    const group = document.createElement('div');
    group.setAttribute('data-repeat', '');
    document.body.append(group);
    const within = add('button', inside, {}, group);
    click(again);
    vi.advanceTimersByTime(120);
    click(again);
    click(within);
    vi.advanceTimersByTime(120);
    click(within);
    expect(act).toHaveBeenCalledTimes(2);
    expect(inside).toHaveBeenCalledTimes(2);
  });

  it('reaches a child of the button, a role=button, a role=switch and a link that leaves the app', () => {
    const calls = { child: 0, role: 0, sw: 0, link: 0 };
    const button = add('button', () => calls.child++);
    const span = document.createElement('span');
    button.append(span);
    const role = add('div', () => calls.role++, { role: 'button' });
    const sw = add('div', () => calls.sw++, { role: 'switch' });
    const link = add('a', (e) => { e.preventDefault(); calls.link++; }, { href: 'https://example.com/x', target: '_blank' });
    for (const target of [span, role, sw, link]) {
      click(target);
      vi.advanceTimersByTime(120);
      click(target);
      vi.advanceTimersByTime(1000);
    }
    expect(calls).toEqual({ child: 1, role: 1, sw: 1, link: 1 });
  });

  it('leaves a link inside the app alone: a hash link and a same-origin link', () => {
    const hash = vi.fn();
    const same = vi.fn();
    const a = add('a', (e) => { e.preventDefault(); hash(); }, { href: '#/page' });
    const b = add('a', (e) => { e.preventDefault(); same(); }, { href: `${window.location.origin}/other` });
    for (const link of [a, b]) {
      click(link);
      vi.advanceTimersByTime(120);
      click(link);
    }
    expect(hash).toHaveBeenCalledTimes(2);
    expect(same).toHaveBeenCalledTimes(2);
  });

  it('does not count a dropped click: a third click is judged against the last one that went through', () => {
    const act = vi.fn();
    const b = add('button', act);
    click(b);
    vi.advanceTimersByTime(200);
    click(b); // dropped, 200 ms after the first
    vi.advanceTimersByTime(200);
    click(b); // 400 ms after the one that went through
    expect(act).toHaveBeenCalledTimes(2);
  });

  it('drops the click with preventDefault', () => {
    const b = add('button', () => {});
    click(b);
    vi.advanceTimersByTime(120);
    const second = new MouseEvent('click', { bubbles: true, cancelable: true });
    b.dispatchEvent(second);
    expect(second.defaultPrevented).toBe(true);
  });

  it('listens on a root it is given, and not beyond it', () => {
    stop();
    const root = document.createElement('div');
    document.body.append(root);
    stop = startSameControlGuard(root);
    const inside = vi.fn();
    const outside = vi.fn();
    const a = add('button', inside, {}, root);
    const b = add('button', outside);
    for (const el of [a, b]) {
      click(el);
      vi.advanceTimersByTime(120);
      click(el);
    }
    expect(inside).toHaveBeenCalledTimes(1);
    expect(outside).toHaveBeenCalledTimes(2);
  });

  it('stops listening when the stop function is called', () => {
    stop();
    const act = vi.fn();
    const b = add('button', act);
    click(b);
    vi.advanceTimersByTime(120);
    click(b);
    expect(act).toHaveBeenCalledTimes(2);
  });
});
