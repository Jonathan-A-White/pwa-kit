// drag-select stands alone: no file of src/ imports anything outside the folder, and only react.ts imports a package (React),
// which package.json names as the only, optional, peer dependency. An import that leaves the folder fails here, so the build does.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(PACKAGE, 'src');

/** Every module specifier a source file names: `from '…'`, a bare `import '…'`, and `import('…')`. */
export const specifiersOf = (text: string): string[] =>
  [...text.matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2] ?? m[3]);

const files = () =>
  readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => ({ name: name.split(sep).join('/'), text: readFileSync(join(SRC, name), 'utf8') }));

describe('packages/drag-select', () => {
  it('has files to check', () => {
    expect(files().map((f) => f.name)).toEqual(expect.arrayContaining(['index.ts', 'range.ts', 'hold.ts', 'edgeScroll.ts', 'hit.ts', 'bindHold.ts', 'dragSelect.ts', 'react.ts']));
  });

  it('imports nothing that leaves the folder', () => {
    const root = SRC + sep;
    const offences: string[] = [];
    for (const { name, text } of files()) {
      for (const spec of specifiersOf(text)) {
        if (!spec.startsWith('.')) continue;
        const target = resolve(SRC, name, '..', spec);
        if (!(target + sep).startsWith(root)) offences.push(`src/${name} imports '${spec}', which leaves the folder`);
      }
    }
    expect(offences).toEqual([]);
  });

  it('imports no package but React, and that in react.ts alone', () => {
    const offences: string[] = [];
    for (const { name, text } of files()) {
      for (const spec of specifiersOf(text)) {
        if (spec.startsWith('.')) continue;
        if (name === 'react.ts' && spec === 'react') continue;
        offences.push(`src/${name} imports the package '${spec}'`);
      }
    }
    expect(offences).toEqual([]);
  });

  it('declares react as its only, optional, peer dependency', () => {
    const pkg = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf-8')) as Record<string, Record<string, unknown> | undefined>;
    for (const k of ['dependencies', 'devDependencies', 'optionalDependencies']) {
      expect(Object.keys(pkg[k] ?? {})).toEqual([]);
    }
    expect(Object.keys(pkg.peerDependencies ?? {})).toEqual(['react']);
    expect(pkg.peerDependenciesMeta).toEqual({ react: { optional: true } });
  });

  it('the check itself sees an import that leaves the folder', () => {
    expect(specifiersOf(`import { copy } from '../../ui/clipboard';\nimport './side';\nconst x = await import("../far");`)).toEqual(['../../ui/clipboard', './side', '../far']);
  });
});
