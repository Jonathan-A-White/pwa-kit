// A made-up app for the tests: a tree of files held in memory, and the settings that go with it.
import type { ReachedConfig, Texts, Tree } from '../src/index.js';

export const FILES: Record<string, string> = {
  'src/a.ts': 'export const a = 1;\nexport interface A { n: number }\n',
  'src/b.ts': "import { a } from './a';\nexport const b = a;\n",
  'src/types-only.ts': "import type { A } from './a';\nexport type { A as Again } from './a';\nexport const t = (x: A): number => x.n;\n",
  'src/address.ts': 'export const url = (book: string): string => `/data/rows/${book}.tsv`;\n',
  'src/strip/strip.ts': 'export const files = (name: string): URL => new URL(`./data/${name}.json`, import.meta.url);\n',
  'src/strip/data/kings.json': '{}',
  'src/late.ts': 'export const late = 1;\n',
  'src/gone-user.ts': "import { gone } from './gone';\nexport const g = gone;\n",
  'src/gathered/one.ts': 'export const one = 1;\n',
  'src/gather.ts': "export const all = import.meta.glob('./gathered/*.ts', { eager: true });\n",
  'src/alone.ts': 'export const alone = 1;\n',
  'data/names.json': '{}',
  'data/rows/x/1.tsv': 'x\n',
  'data/rows-other/1.tsv': 'x\n',
  'docs/pieces/page.md': '# page\n',
  'docs/unread.md': '# only a comment names this\n',
  'notes/unread.md': '# nobody reads this; a comment naming it is no read\n',
  'features/walk.feature': 'Feature: walk\n',
  'scripts/child.mjs': "import './child-part.mjs';\n",
  'scripts/child-part.mjs': 'export const part = 1;\n',
  'scripts/rows.ts': "export const ROWS = 'data/rows';\n",
  'tests/unit/imports.test.ts': "import { b } from '../../src/b';\n// 'notes/unread.md'\nvoid b;\n",
  'tests/unit/typed.test.ts': "import { t } from '../../src/types-only';\nvoid t;\n",
  'tests/unit/lazy.test.ts': "const m = await import('../../src/late');\nvoid m;\n",
  'tests/unit/mocked.test.ts': "vi.mock('../../src/late', () => ({}));\n",
  'tests/unit/gone.test.ts': "import '../../src/gone-user';\n",
  'tests/unit/gather.test.ts': "import '../../src/gather';\n",
  'tests/unit/names.test.ts': "readFileSync('data/names.json', 'utf8');\n",
  'tests/unit/address.test.ts': "import '../../src/address';\n",
  'tests/unit/strip.test.ts': "import '../../src/strip/strip';\n",
  'tests/unit/rows.test.ts': "import { ROWS } from '../../scripts/rows';\nreaddirSync(ROWS);\n",
  'tests/unit/template.test.ts': 'readFileSync(`data/rows/${book}/1.tsv`);\n',
  'tests/unit/pieces.test.ts': "readFileSync(join(process.cwd(), 'docs', 'pieces', 'page.md'));\n",
  'tests/unit/child.test.ts': "spawnSync(process.execPath, ['scripts/child.mjs']);\n",
  'tests/support/serve.ts': 'export const serve = (path: string): string => readFileSync(`public${path}`, "utf8");\n',
  'public/pages/1.json': '{}',
  'public/log.json': '[]',
  '.ignored': 'dist\n',
  'tests/unit/served.test.ts': "import { serve } from '../support/serve';\nserve('/pages/1.json');\n",
  'tests/unit/dot.test.ts': "readFileSync('.ignored', 'utf8');\n",
  'tests/unit/log.test.ts': "readFileSync('public/log.json', 'utf8');\n",
  'tests/unit/own-folder.test.ts': 'const here = join(__dirname);\nreaddirSync(here);\n',
  'tests/unit/tracked.test.ts': "execSync('git ls-files docs grinds');\n",
  'tests/unit/guard.test.ts': "readdirSync('src');\n",
  'features/steps/walk.steps.ts': "await loadFeature('./features/walk.feature');\n",
};

export const treeOf = (files: Record<string, string>): Tree => ({ files: Object.keys(files).sort(), read: (path) => files[path] });

export const isTest = (path: string): boolean => /^(tests\/unit\/.*\.test|features\/steps\/.*\.steps)\.tsx?$/.test(path);

export const CONFIG: ReachedConfig = {
  isTest,
  setUp: [/^vite(st)?\.config\.ts$/, /^tsconfig[^/]*\.json$/, 'tests/setup.ts', 'tests/global-setup.ts'],
  smoke: 'scripts/smoke.txt',
  failedBefore: 'scripts/failed-before.txt',
};

/** A file's text before the change and now, from the values of two made-up trees. */
export const textsOf = (before: Record<string, unknown>, after: Record<string, unknown>): Texts => {
  const text = (from: Record<string, unknown>, path: string): string | null => (path in from ? JSON.stringify(from[path], null, 2) : null);
  return { before: (path) => text(before, path), after: (path) => text(after, path) };
};
