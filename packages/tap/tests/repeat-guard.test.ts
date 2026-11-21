// The repeat-guard detector of pwa-kit/tap/testing: which <button>s step a value in their click handler, and whether each
// says what a quick second tap does (data-repeat). Ported from Lampas's tests/support/repeat-guard.ts (mw-t5shinh.8).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { steppingIn } from '../src/testing.js';

describe('steppingIn', () => {
  it('finds a button whose inline onClick steps a value, and says whether it carries data-repeat', () => {
    const source = `
export const Pager = () => (
  <div>
    <button onClick={() => setPage(page + 1)}>Next</button>
    <button data-repeat onClick={() => setPage(page - 1)}>Previous</button>
    <button onClick={() => save()}>Save</button>
  </div>
);`;
    const found = steppingIn(source, 'Pager.tsx');
    expect(found.map((f) => [f.file, f.line, f.repeats])).toEqual([
      ['Pager.tsx', 4, false],
      ['Pager.tsx', 5, true],
    ]);
    expect(found[0].handler).toBe('() => setPage(page + 1)');
  });

  it("judges a bare handler by the body of the file's own function", () => {
    const source = `
function Counter() {
  const bump = () => {
    count++;
  };
  const reset = () => {
    setCount(0);
  };
  return (<><button onClick={bump}>Up</button><button onClick={reset}>Reset</button></>);
}`;
    expect(steppingIn(source).map((f) => f.handler)).toEqual(['bump']);
  });

  it('finds a component named ...Button and a handler named for stepping, and skips commented code', () => {
    const source = `
// <button onClick={() => n + 1}>not code</button>
<HeaderButton onClick={() => turn(-1)}>Back</HeaderButton>
<button onClick={split.larger}>Larger</button>`;
    expect(steppingIn(source).map((f) => f.handler)).toEqual(['() => turn(-1)', 'split.larger']);
  });

  it("finds a scratch file's offender: a button that steps without data-repeat", () => {
    const dir = mkdtempSync(join(tmpdir(), 'repeat-guard-'));
    try {
      const file = join(dir, 'Scratch.tsx');
      writeFileSync(file, `export const S = () => <button onClick={() => setSize(size + 1)}>Bigger</button>;\n`);
      const offenders = steppingIn(readFileSync(file, 'utf8'), 'Scratch.tsx').filter((f) => !f.repeats);
      expect(offenders).toHaveLength(1);
      expect(offenders[0]).toMatchObject({ file: 'Scratch.tsx', line: 1 });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
