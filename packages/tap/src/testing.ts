// @pwa-kit/tap/testing: a double tap for a test, and the repeat-guard detector. It imports nothing: jsdom's DOM is used as it stands, and a Playwright
// page and locator are typed by the little each needs, so pwa-kit depends on neither.

export interface TwoTapsOptions {
  /** Time between the two taps. The Tester's double taps were about 120 ms apart. Default 120. */
  gapMs?: number;
  /** How to wait gapMs. Default a real `setTimeout`; a test on `vi.useFakeTimers()` passes `vi.advanceTimersByTimeAsync`. */
  wait?: (ms: number) => Promise<unknown>;
}

const sleep = (ms: number): Promise<void> =>
  // a real wait between two taps: the default for a test on real timers
  new Promise((done) => setTimeout(done, ms));

function tap(el: Element): void {
  const init = { bubbles: true, cancelable: true, composed: true, button: 0, pointerId: 1, pointerType: 'touch', isPrimary: true };
  // jsdom may lack PointerEvent; a MouseEvent of the same type reaches the same listeners
  const make = (type: string): Event => (typeof PointerEvent === 'function' ? new PointerEvent(type, init) : new MouseEvent(type, init));
  el.dispatchEvent(make('pointerdown'));
  el.dispatchEvent(make('pointerup'));
  el.dispatchEvent(new MouseEvent('click', init));
}

/**
 * For jsdom: taps `first` (pointerdown, pointerup, click), waits `gapMs`, then calls `under()` for what now sits under
 * the thumb and taps that. jsdom has no `elementFromPoint`, so the test names it. Returns `{ second }`: the element
 * tapped, or null when `under()` found none (nothing was tapped).
 */
export async function twoTaps(
  first: Element,
  under: () => Element | null,
  { gapMs = 120, wait = sleep }: TwoTapsOptions = {},
): Promise<{ second: Element | null }> {
  tap(first);
  await wait(gapMs);
  const second = under();
  if (second) tap(second);
  return { second };
}

/** What `twoTapsAt` needs of a Playwright `Page`. */
export interface TapPage {
  mouse: { click(x: number, y: number): Promise<void> };
}

/** What `twoTapsAt` needs of a Playwright `Locator`. */
export interface TapLocator {
  boundingBox(): Promise<{ x: number; y: number; width: number; height: number } | null>;
}

/**
 * For Playwright: two `page.mouse` clicks at the locator's centre, `gapMs` apart, so the second lands where the view
 * has moved to. Throws when the locator has no bounding box (it is not on the page).
 */
export async function twoTapsAt(
  page: TapPage,
  locator: TapLocator,
  { gapMs = 120 }: Pick<TwoTapsOptions, 'gapMs'> = {},
): Promise<void> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('twoTapsAt: the locator has no bounding box (it is not on the page)');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await sleep(gapMs);
  await page.mouse.click(x, y);
}

// The repeat-guard detector (from Lampas's tests/support/repeat-guard.ts, mw-t5shinh.8). The same-control guard drops a
// second click on one control within the settle moment; a button that steps a value (a page, a size, a count) is the one
// kind a thumb may tap twice on purpose, so each must say: `data-repeat`, or a line on the app's own list saying why one
// tap a moment is right. It reads source text and imports nothing (no node:fs): the app's test reads its files.

/** A handler steps a value when it adds or takes a number from something: `n + 1`, `at - 1`, `+= 1`, `x++`, a literal step (`turn(1)`, `turn(-1)`; 0 is a reset) handed to a call, or a clamp. */
const STEPS = /\b\w+\s*[-+]\s*\d|(?:[-+]=|\+\+|--)(?!\w*>)|\(\s*[-+]?[1-9]\d*(?:\.\d+)?\s*\)|\bMath\.(?:min|max)\(/;
/** A handler named for stepping whose body is in another file or only declared here (`split.larger`, an interface method). */
const STEP_NAME = /^(?:larger|smaller|bigger|increase|decrease|increment|decrement|inc|dec|step\w*)$/i;
/** A button element: a lower-case `<button` or a component named ...Button (HeaderButton). */
const OPEN = /<(button|[A-Z]\w*Button)\b/g;

export interface Stepping {
  /** the file name given to `steppingIn` */
  file: string;
  /** 1-indexed line of the opening tag */
  line: number;
  /** the onClick expression as written, trimmed to one line */
  handler: string;
  /** the tag carries data-repeat */
  repeats: boolean;
}

/** The end of the tag that opens at `start`: the first `>` outside braces and quotes. */
function tagEnd(source: string, start: number): number {
  let depth = 0;
  let quote = '';
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === quote && source[i - 1] !== '\\') quote = '';
    } else if (c === '"' || c === "'" || (c === '`' && depth > 0)) quote = c;
    else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0 && source[i - 1] !== '=') return i;
  }
  return source.length;
}

/** The expression inside `onClick={ ... }` of a tag's text, or null. */
function onClickOf(tag: string): string | null {
  const at = tag.indexOf('onClick={');
  if (at < 0) return null;
  let depth = 0;
  const from = at + 'onClick={'.length;
  for (let i = from; i < tag.length; i++) {
    if (tag[i] === '{') depth++;
    else if (tag[i] === '}') {
      if (depth === 0) return tag.slice(from, i).trim();
      depth--;
    }
  }
  return null;
}

/** The text of a named handler (`const larger = ...`, `function larger(...)`, a property `larger(): void {` or `larger: () =>`) up to the next line that is not indented deeper than its first, for a file's own handlers. */
function bodyOf(source: string, name: string): string {
  const lines = source.split('\n');
  const declared = new RegExp(`^\\s*(?:export\\s+)?(?:const\\s+${name}\\b|function\\s+${name}\\b|(?:async\\s+)?${name}\\s*[:(=])`);
  const found = lines.findIndex((line) => declared.test(line) && !/^\s*(\/\/|\*)/.test(line));
  if (found < 0) return '';
  const indent = lines[found].search(/\S/);
  const body = [lines[found]];
  for (let i = found + 1; i < lines.length; i++) {
    if (lines[i].trim() !== '' && lines[i].search(/\S/) <= indent) {
      if (/^\s*[})\]]/.test(lines[i])) body.push(lines[i]);
      break;
    }
    body.push(lines[i]);
  }
  return body.join('\n');
}

/**
 * The buttons of one source text (a .tsx file's) that step a value in their click handler, each with whether it carries
 * `data-repeat`. A test walks the app's files, calls this on each and fails for any with `repeats: false` that is not on
 * its own list of why one tap a moment is right. Comment lines are not code.
 */
export function steppingIn(source: string, file = 'scratch.tsx'): Stepping[] {
  const code = source
    .split('\n')
    .map((line) => (/^\s*(\/\/|\*|\/\*)/.test(line) ? '' : line))
    .join('\n');
  const found: Stepping[] = [];
  for (const match of code.matchAll(OPEN)) {
    const start = match.index ?? 0;
    const tag = code.slice(start, tagEnd(code, start));
    const handler = onClickOf(tag);
    if (handler === null) continue;
    // a bare name is a handler of the file's own: judge what it does; an inline arrow is judged as written
    const bare = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?$/.test(handler) ? (handler.split('.').pop() ?? '') : '';
    const judged = bare ? bodyOf(code, bare) : handler;
    if (!STEPS.test(judged) && !STEP_NAME.test(bare)) continue;
    found.push({
      file,
      line: code.slice(0, start).split('\n').length,
      handler: handler.replace(/\s+/g, ' ').slice(0, 100),
      repeats: /\bdata-repeat\b/.test(tag),
    });
  }
  return found;
}
