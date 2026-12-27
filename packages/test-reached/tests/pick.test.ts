// The pick: the whole suite or not and why, the three stages, and what no test reaches.
import { describe, expect, it } from 'vitest';
import { listed, pick, readList, wholeSuiteReasons, type Picked, type PickAsk, type ReachedConfig } from '../src/index.js';
import { CONFIG, FILES, isTest, textsOf, treeOf } from './made-up.js';

const picked = (over: Partial<PickAsk> = {}, config: Partial<ReachedConfig> = {}): Picked =>
  pick({ ...CONFIG, ...config }, { tree: treeOf(FILES), changed: ['src/a.ts'], named: [], smoke: ['tests/unit/names.test.ts'], failedBefore: [], texts: textsOf({}, {}), ...over });
const stageFiles = (p: Picked): string[][] => p.stages.map((s) => s.files.map((f) => f.file));

const PACKAGE = { name: 'x', version: '0.0.1', scripts: { test: 'vitest' }, dependencies: { react: '^19.0.0' } };
const LOCK = { name: 'x', version: '0.0.1', packages: { '': { version: '0.0.1', dependencies: { react: '^19.0.0' } }, 'node_modules/react': { version: '19.0.0' } } };

describe('when the whole suite runs', () => {
  it.each(['vitest.config.ts', 'vite.config.ts', 'tests/setup.ts', 'tests/global-setup.ts', 'tsconfig.json', 'tsconfig.app.json'])('%s gives the whole suite and is the reason', (file) => {
    const reasons = wholeSuiteReasons(CONFIG, ['src/a.ts', file], textsOf({}, {}));
    expect(reasons).toHaveLength(1);
    expect(reasons[0]).toContain(file);
  });

  it('a set-up file given as a string is that path and no other', () => {
    expect(wholeSuiteReasons(CONFIG, ['tests/setup.tsx', 'other/tests/setup.ts'], textsOf({}, {}))).toEqual([]);
  });

  it('a dependency in package.json, or in the lockfile, gives the whole suite', () => {
    const changed = { ...PACKAGE, version: '0.0.2', dependencies: { react: '^19.1.0' } };
    expect(wholeSuiteReasons(CONFIG, ['package.json'], textsOf({ 'package.json': PACKAGE }, { 'package.json': changed }))).toEqual(['package.json: dependencies changed']);
    const lock = { ...LOCK, packages: { ...LOCK.packages, 'node_modules/react': { version: '19.1.0' } } };
    expect(wholeSuiteReasons(CONFIG, ['package-lock.json'], textsOf({ 'package-lock.json': LOCK }, { 'package-lock.json': lock }))).toEqual(['package-lock.json: packages changed']);
  });

  it('a version-only change, or a new script, does not', () => {
    const bumped = { 'package.json': { ...PACKAGE, version: '0.0.2' }, 'package-lock.json': { ...LOCK, version: '0.0.2', packages: { ...LOCK.packages, '': { ...LOCK.packages[''], version: '0.0.2' } } } };
    const texts = textsOf({ 'package.json': PACKAGE, 'package-lock.json': LOCK }, bumped);
    expect(wholeSuiteReasons(CONFIG, ['package.json', 'package-lock.json'], texts)).toEqual([]);
    expect(wholeSuiteReasons(CONFIG, ['package.json'], textsOf({ 'package.json': PACKAGE }, { 'package.json': { ...PACKAGE, scripts: { test: 'vitest', more: 'x' } } }))).toEqual([]);
  });

  it('a version-only package.json picks nothing by itself, not even a test that reads it; a new script picks that test', () => {
    const tree = treeOf({ 'package.json': '', 'tests/unit/reads.test.ts': "readFileSync('package.json');\n" });
    const of = (now: object): string[] => stageFiles(picked({ tree, changed: ['package.json'], smoke: [], texts: textsOf({ 'package.json': PACKAGE }, { 'package.json': { ...PACKAGE, ...now } }) })).flat();
    expect(of({ version: '0.0.2' })).toEqual([]);
    expect(of({ scripts: { more: 'x' } })).toEqual(['tests/unit/reads.test.ts']);
  });

  it('a package.json that cannot be compared does, and says so', () => {
    expect(wholeSuiteReasons(CONFIG, ['package.json'], textsOf({}, { 'package.json': PACKAGE }))[0]).toContain('no earlier package.json to compare with');
    expect(wholeSuiteReasons(CONFIG, ['package.json'], textsOf({ 'package.json': PACKAGE }, { 'package.json': PACKAGE }))[0]).toContain('the same as the earlier one');
  });
});

describe('a module every test stands on', () => {
  const made: Record<string, string> = {
    'tests/setup.ts': "import '../src/first';\nimport type { T } from '../src/typed';\nimport './part';\n",
    'src/first.ts': "import './second';\nimport './gone';\n",
    'src/second.ts': '',
    'src/typed.ts': 'export type T = 1;\n',
    'tests/part.ts': "import './under-part';\n",
    'tests/under-part.ts': '',
    'tests/stand-in.ts': '',
    'tests/unit/a.test.ts': '',
  };
  const whole = (file: string, config: Partial<ReachedConfig> = {}): boolean => picked({ tree: treeOf(made), changed: [file], smoke: [] }, config).whole.length > 0;

  it('is followed through what a set-up file imports, a file the change took away too, and not a type', () => {
    expect(['src/first.ts', 'src/second.ts', 'src/gone.ts', 'src/typed.ts'].map((f) => whole(f))).toEqual([true, true, true, false]);
  });

  it('is not one of onlySome, nor what only that imports', () => {
    expect([whole('tests/part.ts'), whole('tests/under-part.ts')]).toEqual([true, true]);
    const onlySome = ['tests/part.ts'];
    expect([whole('tests/part.ts', { onlySome }), whole('tests/under-part.ts', { onlySome }), whole('src/first.ts', { onlySome })]).toEqual([false, false, true]);
  });

  it('is a file an alias stands for', () => {
    expect(whole('tests/stand-in.ts')).toBe(false);
    expect(whole('tests/stand-in.ts', { alias: { 'virtual:thing': 'tests/stand-in' } })).toBe(true);
  });
});

describe('the stages', () => {
  it('are the smoke files, then the changed and the once-failed ones, then the rest, each file once', () => {
    const p = picked({ changed: ['src/a.ts', 'src/late.ts', 'data/names.json', 'tests/unit/typed.test.ts'], failedBefore: ['tests/unit/lazy.test.ts', 'tests/unit/rows.test.ts'] });
    expect(stageFiles(p)).toEqual([
      ['tests/unit/names.test.ts'],
      ['tests/unit/typed.test.ts', 'tests/unit/lazy.test.ts'],
      ['tests/unit/guard.test.ts', 'tests/unit/imports.test.ts', 'tests/unit/mocked.test.ts', 'tests/unit/own-folder.test.ts'],
    ]);
  });

  it('take byNameOnly and notARead from the config', () => {
    expect(stageFiles(picked({ changed: ['public/log.json'], smoke: [] }, { byNameOnly: (path) => path === 'public/log.json' })).flat()).toEqual(['tests/unit/log.test.ts']);
    expect(stageFiles(picked({ changed: ['src/alone.ts'], smoke: [] }, { notARead: (_module, named) => named === 'src' })).flat()).toEqual([]);
  });

  it('a test file given by name runs, whatever it reaches', () => {
    expect(stageFiles(picked({ changed: [], named: ['tests/unit/rows.test.ts'] }))[1]).toEqual(['tests/unit/rows.test.ts']);
  });

  it('hold every test when the whole suite runs, and say why', () => {
    const p = picked({ changed: ['vite.config.ts'] });
    expect(stageFiles(p).flat().sort()).toEqual(Object.keys(FILES).filter(isTest).sort());
    expect(listed(p).join('\n')).toContain('the WHOLE suite: vite.config.ts');
  });

  it('are listed with a reason for each file, and with the changed files no test reaches', () => {
    const text = listed(picked({ changed: ['src/a.ts', 'notes/unread.md'] })).join('\n');
    expect(text).toContain('test:reached: 3 of 20 test files: 1 smoke; 0 changed, given by name or failed before; 2 the rest');
    expect(text).toContain('tests/unit/imports.test.ts  loads src/b.ts, which imports src/a.ts');
    expect(text).toContain('no test reaches: notes/unread.md');
  });

  it('name a smoke line whose file is gone, and the list it is in', () => {
    const p = picked({ smoke: ['tests/unit/names.test.ts', 'tests/unit/renamed.test.ts'] });
    expect(stageFiles(p)[0]).toEqual(['tests/unit/names.test.ts']);
    expect(listed(p).join('\n')).toContain('in scripts/smoke.txt but not there: tests/unit/renamed.test.ts');
  });
});

describe('a checked-in list', () => {
  it('is a path a line, with comments and empty lines left out', () => {
    expect(readList('# the smoke list\ntests/a.test.ts  # 2026-01-02 a blank page\n\n  tests/b.test.ts\n')).toEqual(['tests/a.test.ts', 'tests/b.test.ts']);
  });
});
