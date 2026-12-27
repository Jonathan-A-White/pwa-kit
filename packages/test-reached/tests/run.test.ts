// The run: the stages with a stand-in runner, the replay of old landings, and the whole command in a made-up git repository.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pick, replayReport, runStages, testReached, type Landing, type ReachedConfig } from '../src/index.js';
import { CONFIG, FILES, textsOf, treeOf } from './made-up.js';

const HOOK_MS = 120_000;

describe('the run', () => {
  const buildFiles = ['tests/unit/mocked.test.ts'];
  const three = () =>
    pick(
      { ...CONFIG, buildFiles },
      { tree: treeOf(FILES), changed: ['src/a.ts', 'src/late.ts'], named: [], smoke: ['tests/unit/names.test.ts'], failedBefore: ['tests/unit/lazy.test.ts', 'tests/unit/mocked.test.ts'], texts: textsOf({}, {}) },
    );
  const run = async (codeOf: (files: string[]) => number) => {
    const runs: { files: string[]; build: boolean }[] = [];
    const lines: string[] = [];
    const code = await runStages(three(), (files, build) => (runs.push({ files, build }), codeOf(files)), (line) => lines.push(line));
    return { runs, code, said: lines.join('\n') };
  };

  it('a green run starts every stage, the tests that build in a run of their own', async () => {
    const { runs, code } = await run(() => 0);
    expect(code).toBe(0);
    expect(runs).toEqual([
      { files: ['tests/unit/names.test.ts'], build: false },
      { files: ['tests/unit/lazy.test.ts'], build: false },
      { files: ['tests/unit/mocked.test.ts'], build: true },
      { files: ['tests/unit/guard.test.ts', 'tests/unit/imports.test.ts'], build: false },
    ]);
  });

  it('a red smoke stage ends it with a non-zero exit and starts no later stage', async () => {
    const { runs, code, said } = await run(() => 1);
    expect(code).toBe(1);
    expect(runs.map((r) => r.files)).toEqual([['tests/unit/names.test.ts']]);
    expect(said).toContain('4 test files of the later stages were not run');
  });

  it('a red second stage is run to its end, so every failure of it shows, and the last stage is not started', async () => {
    const { runs, code } = await run((files) => (files.includes('tests/unit/lazy.test.ts') ? 3 : 0));
    expect(code).toBe(3);
    expect(runs.map((r) => r.files)).toEqual([['tests/unit/names.test.ts'], ['tests/unit/lazy.test.ts'], ['tests/unit/mocked.test.ts']]);
  });
});

describe('the replay of old landings', () => {
  const record = (batch: number, failed: string[], out: string[] = []): Landing => ({ batch, base: 'b', tip: 't', failed, out_of_reach: out });

  it('says what the rule would have caught, lists what was out of reach, and is red on a failure it misses', () => {
    const selected = new Map<number | string, string[]>([[1, ['a']], [2, []], [3, []]]);
    const report = replayReport([record(1, ['a']), record(2, ['b'], ['b']), record(3, ['c'])], (r) => ({ selected: new Set(selected.get(r.batch)), whole: false, of: 9 }));
    const text = report.lines.join('\n');
    expect(text).toContain('3 landings: 1 caught, 1 out of reach, 1 MISSED');
    expect(text).toContain('out of reach  2  b');
    expect(text).toContain('MISSED  3  c');
    expect(report.code).toBe(1);
  });

  it('is green when nothing in reach is missed, and names a landing whose commits are gone', () => {
    const report = replayReport([record(1, ['a']), record(2, ['b'])], (r) => (r.batch === 2 ? null : { selected: new Set(['a']), whole: false, of: 9 }));
    expect(report.code).toBe(0);
    expect(report.lines.join('\n')).toContain('commits gone  2');
    expect(report.lines.at(-1)).toBe('2 landings: 1 caught, 0 out of reach, 0 MISSED, 1 gone');
  });
});

describe('the command, in a made-up repository', () => {
  let root = '';
  const git = (...args: string[]): string => execFileSync('git', ['-c', 'user.name=made', '-c', 'user.email=made@example.invalid', ...args], { cwd: root, encoding: 'utf8' }).trim();
  const write = (files: Record<string, string>): void => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
  };
  const commit = (says: string): string => {
    git('add', '-A');
    git('commit', '-q', '-m', says);
    return git('rev-parse', 'HEAD');
  };
  const ask = async (argv: string[], config: Partial<ReachedConfig> = {}) => {
    const lines: string[] = [];
    const code = await testReached({ ...CONFIG, ...config }, argv, { root, say: (line) => lines.push(line) });
    return { code, text: lines.join('\n') };
  };
  const runs = (): { files: string[]; tz: string | null; build: string | null }[] =>
    readFileSync(join(root, 'runs.log'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'test-reached-'));
    git('init', '-q', '-b', 'main');
    write({
      ...FILES,
      'package.json': JSON.stringify({ version: '0.0.1', dependencies: { x: '1' } }),
      'scripts/smoke.txt': 'tests/unit/names.test.ts # opens\n',
      'scripts/failed-before.txt': 'tests/unit/lazy.test.ts\n',
      '.gitignore': 'node_modules\nruns.log\n',
      // a stand-in for vitest: notes what it was run with, and is red for the files RED names
      'node_modules/vitest/vitest.mjs': `import { appendFileSync } from 'node:fs';
const files = process.argv.slice(2);
appendFileSync('runs.log', JSON.stringify({ files, tz: process.env.TZ ?? null, build: process.env.PART ?? null }) + '\\n');
process.exit(files.some((f) => f === process.env.RED) ? 1 : 0);
`,
    });
    commit('first');
  }, HOOK_MS);
  afterAll(() => rmSync(root, { recursive: true, force: true }), HOOK_MS);
  // the gate that runs this file may set it, and it adds a flag to each run
  beforeEach(() => void vi.stubEnv('MW_TIMING', ''));
  afterEach(() => void vi.unstubAllEnvs());

  it('--list prints the files and why, and runs nothing', async () => {
    const { code, text } = await ask(['src/a.ts', '--list']);
    expect(code).toBe(0);
    expect(text).toContain('tests/unit/imports.test.ts  loads src/b.ts, which imports src/a.ts');
    expect(() => runs()).toThrow();
  });

  it('runs vitest once a stage, the tests that build with buildEnv, and stops at a red one', async () => {
    const config = { env: { TZ: 'UTC', RED: '' }, buildFiles: ['tests/unit/mocked.test.ts'], buildEnv: { PART: 'build' } };
    expect((await ask(['./src/late.ts'], config)).code).toBe(0);
    const rest = ['tests/unit/guard.test.ts'];
    expect(runs()).toEqual([
      { files: ['run', 'tests/unit/names.test.ts'], tz: 'UTC', build: null },
      { files: ['run', 'tests/unit/lazy.test.ts'], tz: 'UTC', build: null },
      { files: ['run', ...rest], tz: 'UTC', build: null },
      { files: ['run', 'tests/unit/mocked.test.ts'], tz: 'UTC', build: 'build' },
    ]);
    rmSync(join(root, 'runs.log'));
    const red = await ask(['src/late.ts'], { ...config, env: { TZ: 'UTC', RED: 'tests/unit/lazy.test.ts' } });
    expect(red.code).toBe(1);
    expect(runs()).toHaveLength(2);
    expect(red.text).toContain('2 test files of the later stages were not run');
  });

  it('under MW_TIMING, a stage the vitest config leaves empty is no failure', async () => {
    rmSync(join(root, 'runs.log'), { force: true });
    vi.stubEnv('MW_TIMING', 'skip');
    expect((await ask(['notes/unread.md'])).code).toBe(0);
    expect(runs().map((r) => r.files)).toEqual([['run', '--passWithNoTests', 'tests/unit/names.test.ts']]);
  });

  it('compares package.json with where the branch left main, or with --base', async () => {
    const first = git('rev-parse', 'HEAD');
    git('checkout', '-q', '-b', 'story');
    write({ 'package.json': JSON.stringify({ version: '0.0.2', dependencies: { x: '1' } }) });
    commit('version');
    expect((await ask(['package.json', '--list'])).text).not.toContain('WHOLE');
    write({ 'package.json': JSON.stringify({ version: '0.0.2', dependencies: { x: '2' } }) });
    commit('dependency');
    expect((await ask(['package.json', '--list'])).text).toContain('the WHOLE suite: package.json: dependencies changed');
    expect((await ask(['package.json', '--list', '--base', 'HEAD~1'])).text).toContain('dependencies changed');
    expect((await ask(['package.json', '--list', '--base', first])).text).toContain('dependencies changed');
    git('checkout', '-q', 'main');
  });

  it('--replay asks the rule about old landings, read from git', async () => {
    const base = git('rev-parse', 'HEAD');
    write({ 'src/a.ts': 'export const a = 2;\n' });
    const tip = commit('a landing');
    const landings: Landing[] = [
      { batch: 7, base, tip, failed: ['tests/unit/imports.test.ts'], out_of_reach: [] },
      { batch: 8, base, tip, failed: ['tests/unit/rows.test.ts'], out_of_reach: [] },
      { batch: 9, base: '0'.repeat(40), tip, failed: ['tests/unit/rows.test.ts'], out_of_reach: [] },
    ];
    writeFileSync(join(root, 'runs.log'), JSON.stringify(landings));
    const { code, text } = await ask(['--replay', 'runs.log']);
    expect(text).toContain('MISSED  8  tests/unit/rows.test.ts');
    expect(text).toContain('3 landings: 1 caught, 0 out of reach, 1 MISSED, 1 gone');
    expect(code).toBe(1);
  });

  it('says how it is used when nothing is given, or an option it does not know', async () => {
    expect(await ask([])).toMatchObject({ code: 2, text: expect.stringContaining('usage: npm run test:reached') });
    expect(await ask(['--lisst', 'src/a.ts'])).toMatchObject({ code: 2, text: expect.stringContaining('unknown: --lisst') });
    expect((await ask(['--replay'])).code).toBe(2);
  });
});

describe('the README', () => {
  const readme = readFileSync(fileURLToPath(new URL('../README.md', import.meta.url)), 'utf8');

  it('shows the whole script an app writes, under 40 lines', () => {
    const script = /```ts\n(\/\/ scripts\/test-reached\.ts[\s\S]*?)```/.exec(readme)![1].trimEnd();
    expect(script.split('\n').length).toBeLessThan(40);
    for (const named of ["from 'pwa-kit/test-reached'", 'isTest:', 'setUp:', 'smoke:', 'failedBefore:', 'await testReached(']) expect(script).toContain(named);
  });
});
