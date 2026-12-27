// The rule: which tests a list of changed files can reach, on a small made-up tree.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { folderTree, reach, relativeImports, type Ask } from '../src/index.js';
import { FILES, isTest, treeOf } from './made-up.js';

const ask = (changed: string[], over: Partial<Ask> = {}) => reach({ tree: treeOf(FILES), resolve: relativeImports(), changed, isTest, ...over });
const reached = (...changed: string[]) => ask(changed);
/** The tests a change reaches, without the guards that scan a folder of the tree (each is asked for by name below). */
const names = (...changed: string[]): string[] =>
  [...reached(...changed).tests.keys()]
    .map((t) => t.replace(/^.*\//, '').replace(/\.(test|steps)\.tsx?$/, ''))
    .filter((n) => n !== 'guard' && n !== 'own-folder' && n !== 'tracked')
    .sort();

describe('the tests a change can reach', () => {
  it('follows a runtime import, through another module, and not a type-only one', () => {
    expect(names('src/a.ts')).toEqual(['imports']);
    expect(names('src/types-only.ts')).toEqual(['typed']);
  });

  it('follows import(), vi.mock() and import.meta.glob', () => {
    expect(names('src/late.ts')).toEqual(['lazy', 'mocked']);
    expect(names('src/gathered/one.ts')).toEqual(['gather']);
  });

  it('follows an import of a file the change took away', () => {
    expect(names('src/gone.ts')).toEqual(['gone']);
  });

  it('a file named in a string reaches the test that names it', () => {
    expect(names('data/names.json')).toEqual(['names']);
    expect(names('docs/pieces/page.md')).toEqual(['pieces']);
  });

  it('a folder named in a string reaches every test that loads the module naming it, and a folder that only starts the same does not', () => {
    expect(names('data/rows/x/1.tsv')).toEqual(['rows', 'template']);
    expect(names('data/rows-other/1.tsv')).toEqual([]);
  });

  it("'./data/' is the folder beside the module, not the one at the root", () => {
    expect(names('src/strip/data/kings.json')).toEqual(['strip']);
  });

  it('a .feature file reaches its steps', () => {
    expect(names('features/walk.feature')).toEqual(['walk']);
  });

  it('a script run by its path reaches the test that runs it, and so does what that script imports', () => {
    expect(names('scripts/child-part.mjs')).toEqual(['child']);
  });

  it('a code file that is said to be no script is read by the module that names it, and what it imports is not followed', () => {
    const isScript = (): boolean => false;
    expect([...ask(['scripts/child-part.mjs'], { isScript }).tests.keys()]).toEqual([]);
    expect([...ask(['scripts/child.mjs'], { isScript }).tests.keys()]).toEqual(['tests/unit/child.test.ts']);
  });

  it('a file that is said to be no code is not read as a module', () => {
    expect([...ask(['src/a.ts'], { isCode: (path) => path.endsWith('.ts') && path !== 'src/b.ts' }).tests.keys()]).toEqual(['tests/unit/guard.test.ts']);
  });

  it('a scanned source folder reaches the guard that scans it', () => {
    expect([...reached('src/alone.ts').tests.keys()]).toEqual(['tests/unit/guard.test.ts']);
  });

  it('a test that scans its own folder, or lists a folder with git, is reached by what is in it', () => {
    expect([...reached('tests/unit/typed.test.ts').tests.keys()]).toContain('tests/unit/own-folder.test.ts');
    expect([...reached('docs/unread.md').tests.keys()]).toEqual(['tests/unit/tracked.test.ts']);
  });

  it('a template that begins with a top folder reads that folder, and a dot file is a file', () => {
    expect(names('public/pages/1.json')).toEqual(['served']);
    expect(names('.ignored')).toEqual(['dot']);
  });

  it('a file every landing writes reaches only what names it, when it is said to', () => {
    expect(names('public/log.json')).toEqual(['log', 'served']);
    expect([...ask(['public/log.json'], { byNameOnly: (path) => path === 'public/log.json' }).tests.keys()]).toEqual(['tests/unit/log.test.ts']);
  });

  it('a folder a module only names, and is said not to read, reaches nothing through it', () => {
    const { tests, unreached } = ask(['src/alone.ts'], { notARead: (module, named) => module === 'tests/unit/guard.test.ts' && named === 'src' });
    expect([...tests.keys()]).toEqual([]);
    expect(unreached).toEqual(['src/alone.ts']);
  });

  it('a changed test always runs, and each test says why', () => {
    const { tests } = reached('tests/unit/names.test.ts', 'src/a.ts', 'data/rows/x/1.tsv');
    expect(tests.get('tests/unit/names.test.ts')).toBe('changed');
    expect(tests.get('tests/unit/imports.test.ts')).toBe('loads src/b.ts, which imports src/a.ts');
    expect(tests.get('tests/unit/rows.test.ts')).toBe('loads scripts/rows.ts, which reads data/rows/x/1.tsv');
    expect(tests.get('tests/unit/template.test.ts')).toBe('reads data/rows/x/1.tsv');
  });

  it('names a changed file no test reaches', () => {
    expect(reached('notes/unread.md', 'src/a.ts').unreached).toEqual(['notes/unread.md']);
  });

  it('parses a module with the same key once over many trees', () => {
    let reads = 0;
    const tree = { files: Object.keys(FILES), read: (path: string) => (reads++, FILES[path]), key: (path: string) => path };
    const parsed: Ask['parsed'] = new Map();
    const first = ask(['src/a.ts'], { tree, parsed });
    const after = reads;
    expect(ask(['src/a.ts'], { tree, parsed })).toEqual(first);
    expect(after).toBeGreaterThan(0);
    expect(reads).toBe(after);
  });
});

describe('the import resolver', () => {
  const there = new Set(['src/x.ts', 'src/deep/index.tsx', 'tests/stand-in.ts', 'src/written.mts']);
  const to = (specifier: string, alias?: Record<string, string>) => relativeImports(alias)(specifier, 'src/from.ts', (path) => there.has(path));

  it('finds a relative path, one from the root, a folder and a .js written for a .ts', () => {
    expect(['./x', '/src/x.ts', './deep', './x.js', './written.mjs', './x?raw'].map((s) => to(s))).toEqual(['src/x.ts', 'src/x.ts', 'src/deep/index.tsx', 'src/x.ts', 'src/written.mts', 'src/x.ts']);
  });

  it('gives null for a package and for what is not there', () => {
    expect([to('react'), to('./nothing')]).toEqual([null, null]);
  });

  it('follows an alias: a whole name, or the start of one', () => {
    const alias = { 'virtual:thing': 'tests/stand-in', '@/': 'src/' };
    expect([to('virtual:thing', alias), to('@/x', alias), to('@other/x', alias)]).toEqual(['tests/stand-in.ts', 'src/x.ts', null]);
  });
});

describe('a folder as a tree', () => {
  it('holds its files by their path from the root, without node_modules, dist and dot folders', () => {
    const root = mkdtempSync(join(tmpdir(), 'test-reached-'));
    try {
      for (const path of ['src/a.ts', '.ignored', 'node_modules/x/i.js', 'dist/a.js', '.git/HEAD']) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), path);
      }
      const tree = folderTree(root);
      expect(tree.files).toEqual(['.ignored', 'src/a.ts']);
      expect(tree.read('src/a.ts')).toBe('src/a.ts');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
