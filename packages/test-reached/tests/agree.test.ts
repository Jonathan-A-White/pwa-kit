// The helper for an app's own test: whether isTest and setUp agree with the app's vitest config.
import { defineConfig } from 'vitest/config';
import { describe, expect, it } from 'vitest';
import { disagreements, type ReachedConfig, type VitestSettings } from '../src/index.js';
import { CONFIG, FILES } from './made-up.js';

const files = [...Object.keys(FILES), 'tests/setup.ts', 'tests/global-setup.ts'];
const INCLUDE = ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx', 'features/steps/**/*.steps.{ts,tsx}'];
const test = { include: INCLUDE, setupFiles: ['./tests/setup.ts'], globalSetup: './tests/global-setup.ts' };
const told = (vitest: VitestSettings, config: Partial<ReachedConfig> = {}): string => disagreements({ ...CONFIG, ...config }, vitest, { files }).join('\n');

describe('isTest and the include globs', () => {
  it('agree, with a config made by defineConfig', () => {
    expect(disagreements(CONFIG, defineConfig({ test }), { files })).toEqual([]);
  });

  it('a glob isTest does not take is told, though no file is there yet', () => {
    expect(told({ test: { ...test, include: [...INCLUDE, 'tests/more/**/*.test.ts'] } })).toMatch(/isTest does not take.*tests\/more\/x\.test\.ts/);
  });

  it('a file isTest takes and no glob does is told', () => {
    expect(told({ test: { ...test, include: INCLUDE.slice(0, 2) } })).toMatch(/isTest takes.*features\/steps\/.*\.steps\.ts/);
    expect(told({ test }, { isTest: (path) => CONFIG.isTest(path) || /^src\/.*\.test\.ts$/.test(path) })).toMatch(/isTest takes.*src\/.*x\.test\.ts/);
  });

  it('a file the config leaves out for this run is no disagreement either way', () => {
    expect(told({ test: { ...test, exclude: ['tests/unit/names.test.ts'] } })).toBe('');
    expect(told({ test: { ...test, include: [...INCLUDE, 'tests/e2e/**/*.test.ts'], exclude: ['tests/e2e/**'] } })).toBe('');
  });

  it("vitest's own include stands in for one not given", () => {
    const isTest = (path: string): boolean => /\.(test|spec)\.[cm]?[jt]sx?$/.test(path);
    expect(told({ test: { setupFiles: test.setupFiles, globalSetup: test.globalSetup } }, { isTest })).toBe('');
    expect(told({}, {})).toMatch(/isTest does not take/);
  });

  it('every project counts, with what it takes from the root when it extends it', () => {
    const { include, ...rest } = test;
    const two = { test: { ...rest, projects: [{ extends: true, test: { include: include.slice(0, 2) } }, { extends: true, test: { include: include.slice(2) } }] } };
    expect(told(two)).toBe('');
    expect(told({ test: { ...rest, projects: two.test.projects.slice(1) } })).toMatch(/isTest takes/);
    expect(told({ test: { ...test, projects: [{ extends: true, test: { include: ['tests/more/*.test.ts'] } }] } })).toMatch(/isTest does not take.*tests\/more\/x\.test\.ts/);
  });

  it('says so when a project or a glob cannot be read here', () => {
    expect(told({ test: { ...test, projects: ['packages/*'] } })).toContain('cannot be compared');
    expect(told({ test: { ...test, include: [...INCLUDE, 'tests/!(e2e)/*.test.ts'] } })).toContain('tests/!(e2e)/*.test.ts');
  });
});

describe('setUp and the set-up files', () => {
  it('a setupFiles or globalSetup entry that setUp does not hold is told, of a project too', () => {
    expect(told({ test: { ...test, setupFiles: ['./tests/setup.ts', './tests/setup-dom.ts'] } })).toContain('tests/setup-dom.ts');
    expect(told({ test }, { setUp: ['tests/setup.ts'] })).toContain('tests/global-setup.ts');
    expect(told({ test: { ...test, projects: [{ extends: true, test: { setupFiles: 'tests/more-setup.ts' } }] } })).toContain('tests/more-setup.ts');
  });

  it('a whole path is read from the root, and a package is no file of the app', () => {
    const at = (setupFiles: string[]): string[] => disagreements(CONFIG, { test: { ...test, setupFiles } }, { files, root: '/app' });
    expect(at(['/app/tests/setup.ts', '@testing-library/jest-dom/vitest'])).toEqual([]);
    expect(at(['/app/tests/other.ts']).join('\n')).toContain('tests/other.ts');
  });
});
