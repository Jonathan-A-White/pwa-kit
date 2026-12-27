// The pick: whether the whole suite runs and why, the three stages, and the changed files no test reaches.
import { isSetUp, type ReachedConfig } from './config.js';
import { importedBy, reach, relativeImports, type Ask, type Tree } from './reach.js';

/** The files of a checked-in list: a path a line, `#` starts a comment. */
export const readList = (text: string): string[] => text.split('\n').map((line) => line.replace(/#.*$/, '').trim()).filter(Boolean);

/** The set-up files and what runs inside every test or sets up every run: what they import, and the files the alias stands for. */
function stoodOn(config: ReachedConfig, tree: Tree, changed: readonly string[], parsed: Ask['parsed']): Set<string> {
  const { alias = {}, onlySome = [] } = config;
  const resolve = relativeImports(alias);
  const known = new Set([...tree.files, ...changed]);
  const aliased = Object.keys(alias).map((name) => resolve(name, '', (path) => known.has(path))).filter((path) => path !== null);
  const roots = [...[...known].filter((file) => isSetUp(config, file)), ...aliased];
  return importedBy({ tree, resolve, roots, changed, stop: new Set(onlySome), parsed });
}

/** A file's text before the change and now; null where it is not there. */
export interface Texts {
  before: (path: string) => string | null;
  after: (path: string) => string | null;
}

const without = (from: Record<string, unknown>, ...keys: string[]): Record<string, unknown> => Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)));

/** package.json or the lockfile without what no test stands on: its version, and the names of the scripts. */
function dependenciesOf(text: string): Record<string, unknown> {
  const rest = without(JSON.parse(text) as Record<string, unknown>, 'version', 'scripts');
  const packages = rest.packages as Record<string, Record<string, unknown>> | undefined;
  return packages?.[''] ? { ...rest, packages: { ...packages, '': without(packages[''], 'version') } } : rest;
}

/** package.json or the lockfile with nothing changed but its version, once its dependencies are known to be the same. */
function versionOnly(file: string, { before, after }: Texts): boolean {
  const scripts = (text: string | null): string => JSON.stringify((JSON.parse(text ?? '{}') as { scripts?: unknown }).scripts);
  return scripts(before(file)) === scripts(after(file));
}

/** Why the whole suite must run, a line for each changed file every test stands on (`loaded`: what the set-up files import); none when the tests a change reaches are enough. */
export function wholeSuiteReasons(config: Pick<ReachedConfig, 'setUp'>, changed: readonly string[], { before, after }: Texts, loaded: ReadonlySet<string> = new Set()): string[] {
  return changed.flatMap((file) => {
    if (loaded.has(file) || isSetUp(config, file)) return [`${file}: every test stands on it`];
    if (file !== 'package.json' && file !== 'package-lock.json') return [];
    const [was, now] = [before(file), after(file)];
    if (was === null || now === null) return [`${file}: no ${was === null ? `earlier ${file}` : `${file} now`} to compare with`];
    if (was === now) return [`${file}: named as changed but the same as the earlier one, so what changed cannot be told`];
    const [a, b] = [dependenciesOf(was), dependenciesOf(now)];
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    return keys.length > 0 ? [`${file}: ${keys.join(', ')} changed`] : [];
  });
}

export interface Picked {
  /** why the whole suite runs; empty when it does not */
  whole: string[];
  stages: { name: string; files: { file: string; reason: string }[] }[];
  unreached: string[];
  /** lines of the smoke list whose file is not there */
  missing: string[];
  /** the smoke list's own path */
  smokeList: string;
  buildFiles: readonly string[];
  /** how many test files there are in all */
  of: number;
}

export interface PickAsk {
  tree: Tree;
  changed: readonly string[];
  /** test files given by name: they run whatever they reach */
  named: readonly string[];
  smoke: readonly string[];
  failedBefore: readonly string[];
  texts: Texts;
  parsed?: Ask['parsed'];
}

export function pick(config: ReachedConfig, { tree, changed, named, smoke, failedBefore, texts, parsed }: PickAsk): Picked {
  const { isTest, isCode, isScript, byNameOnly, notARead } = config;
  const all = tree.files.filter(isTest);
  const there = new Set(all);
  const whole = wholeSuiteReasons(config, changed, texts, stoodOn(config, tree, changed, parsed));
  // a version-only package.json is no change to any test
  const counted = changed.filter((file) => whole.length > 0 || !/^package(-lock)?\.json$/.test(file) || !versionOnly(file, texts));
  const { tests, unreached } = reach({ tree, resolve: relativeImports(config.alias), changed: counted, isTest, isCode, isScript, byNameOnly, notARead, parsed });
  const reasons = new Map<string, string>(whole.length > 0 ? all.map((file) => [file, tests.get(file) ?? 'the whole suite'] as const) : tests);
  for (const file of named) if (there.has(file) && !tests.has(file)) reasons.set(file, 'given by name');
  const first = new Set([...named, ...changed].filter((file) => there.has(file)));
  const failed = new Set(failedBefore);
  const smoked = new Set(smoke.filter((file) => there.has(file)));
  const rest = [...reasons].filter(([file]) => !smoked.has(file)).map(([file, reason]) => ({ file, reason })).sort((a, b) => (a.file < b.file ? -1 : 1));
  return {
    whole,
    stages: [
      { name: 'smoke', files: [...smoked].map((file) => ({ file, reason: 'smoke' })) },
      { name: 'changed, given by name or failed before', files: [...rest.filter((f) => first.has(f.file)), ...rest.filter((f) => !first.has(f.file) && failed.has(f.file))] },
      { name: 'the rest', files: rest.filter((f) => !first.has(f.file) && !failed.has(f.file)) },
    ],
    unreached,
    missing: smoke.filter((file) => !there.has(file)),
    smokeList: config.smoke,
    buildFiles: config.buildFiles ?? [],
    of: all.length,
  };
}

/** The lines above every run: how much runs, why the whole suite does, and what no test reaches. */
export function summary({ whole, stages, unreached, missing, smokeList, of }: Picked): string[] {
  const count = stages.reduce((n, s) => n + s.files.length, 0);
  return [
    `test:reached: ${count} of ${of} test files: ${stages.map((s) => `${s.files.length} ${s.name}`).join('; ')}`,
    ...whole.map((why) => `  the WHOLE suite: ${why}`),
    ...unreached.map((file) => `  no test reaches: ${file}`),
    ...missing.map((file) => `  in ${smokeList} but not there: ${file}`),
  ];
}

/** The summary, then every file of each stage and why it is there. */
export const listed = (p: Picked): string[] => [...summary(p), ...p.stages.flatMap((s, i) => [`${i + 1}. ${s.name} (${s.files.length})`, ...s.files.map((f) => `   ${f.file}  ${f.reason}`)])];
