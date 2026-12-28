// worker-guard is for a service worker, never a page: it imports nothing but its own files, names no dependency,
// reaches for no window or DOM, and no other library of the kit imports it.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packages = resolve(root, '..');
const sources = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf-8' })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => join(dir, f));
const files = sources(join(root, 'src'));
const read = (f: string): string => readFileSync(f, 'utf-8');
const specifiers = (f: string): string[] => [...read(f).matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? '');

describe('packages/worker-guard', () => {
  it('has source to check', () => {
    expect(files.map((f) => f.slice(root.length + 1)).sort()).toEqual(['src/answerLimit.ts', 'src/index.ts', 'src/precacheGuard.ts']);
  });

  it('imports only its own files', () => {
    expect(files.flatMap(specifiers).filter((s) => !s.startsWith('./'))).toEqual([]);
  });

  it('declares no dependency in its package.json', () => {
    const pkg = JSON.parse(read(join(root, 'package.json'))) as Record<string, unknown>;
    for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
      expect(Object.keys((pkg[k] as Record<string, string> | undefined) ?? {})).toEqual([]);
    }
  });

  it('reaches for no page', () => {
    for (const f of files) expect(read(f), f).not.toMatch(/\b(window|document|localStorage|sessionStorage|navigator)\b[.[]/);
  });

  it('is imported by no other library of the kit', () => {
    const others = readdirSync(packages).filter((name) => name !== 'worker-guard');
    const importing = others
      .flatMap((name) => sources(join(packages, name, 'src')))
      .filter((f) => specifiers(f).some((s) => s.includes('worker-guard')));
    expect(importing).toEqual([]);
  });
});
