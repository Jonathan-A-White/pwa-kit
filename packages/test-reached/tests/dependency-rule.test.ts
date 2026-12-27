// test-reached stands alone and is for a script: it imports only node's own modules and typescript, an optional peer (the rule parses
// with the app's own copy), and nothing else of the kit imports it, so no page of an app can load it by way of another entry point.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packages = resolve(root, '..');
const sources = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { recursive: true, encoding: 'utf-8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f)) : []);
const specifiersOf = (text: string): string[] => [...text.matchAll(/^(?:import|export)\b[^;]*?\bfrom\s*['"]([^'"]+)['"]/gm)].map((m) => m[1]);

describe('packages/test-reached', () => {
  const own = sources(join(root, 'src'));

  it("imports only its own files, node's and typescript", () => {
    expect(own.length).toBeGreaterThan(3);
    const outside = own.flatMap((f) => specifiersOf(readFileSync(f, 'utf-8'))).filter((s) => !s.startsWith('./') && !s.startsWith('node:'));
    expect([...new Set(outside)]).toEqual(['typescript']);
  });

  it('is imported by nothing else of the kit', () => {
    const others = readdirSync(packages).filter((name) => name !== 'test-reached').flatMap((name) => sources(join(packages, name, 'src')));
    expect(others.length).toBeGreaterThan(20);
    expect(others.filter((f) => readFileSync(f, 'utf-8').includes('test-reached'))).toEqual([]);
  });

  it('declares no dependency but an optional peer on typescript', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')) as Record<string, unknown>;
    for (const k of ['dependencies', 'devDependencies', 'optionalDependencies']) expect(pkg[k]).toBeUndefined();
    expect(Object.keys(pkg.peerDependencies as Record<string, string>)).toEqual(['typescript']);
    expect(pkg.peerDependenciesMeta).toEqual({ typescript: { optional: true } });
  });
});
