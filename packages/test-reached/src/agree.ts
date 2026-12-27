// For an app's own test: isTest and setUp are written by hand beside the app's vitest config, and a glob or a set-up file added there
// would otherwise be missed by the short run without a word.
import { isAbsolute, posix, relative } from 'node:path';
import { isSetUp, type ReachedConfig } from './config.js';
import { relativeImports } from './reach.js';
import { checkoutFiles } from './run.js';

/** The part of a vitest config that is read here; what defineConfig gives fits. */
export interface VitestSettings {
  test?: VitestTest & { projects?: readonly unknown[] };
}
interface VitestTest {
  include?: readonly string[];
  exclude?: readonly string[];
  setupFiles?: string | readonly string[];
  globalSetup?: string | readonly string[];
}

/** vitest's own test.include, for a config that gives none. */
const VITEST_INCLUDE = ['**/*.{test,spec}.?(c|m)[jt]s?(x)'];

/** `a{b,c}` as `ab` and `ac`. */
const braces = (glob: string): string[] => {
  const choice = /\{([^{}]*)\}/.exec(glob);
  return choice ? choice[1].split(',').flatMap((one) => braces(glob.replace(choice[0], () => one))) : [glob];
};

/** One glob without braces as a pattern over whole paths, or null for a form not known here (`!(a)`): `**`, `*`, `?`, `[ab]`, `?(a|b)`, `*(a)`, `+(a)`, `@(a)`. */
function pattern(glob: string): RegExp | null {
  let out = '';
  const closes: string[] = [];
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '!' && glob[i + 1] === '(') return null;
    if ('?*+@'.includes(c) && glob[i + 1] === '(') {
      out += '(?:';
      closes.push(c === '@' ? ')' : `)${c}`);
      i++;
    } else if (glob.startsWith('**/', i)) {
      out += '(?:[^/]+/)*';
      i += 2;
    } else if (glob.startsWith('**', i)) {
      out += '.*';
      i++;
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else if (c === ')' && closes.length > 0) out += closes.pop();
    else if (c === '|' && closes.length > 0) out += '|';
    else if (c === '[' && glob.indexOf(']', i + 2) > 0) {
      const end = glob.indexOf(']', i + 2);
      out += `[${glob.slice(i + 1, end).replace(/^!/, '^').replace(/\\/g, '\\\\')}]`;
      i = end;
    } else out += c.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  }
  return closes.length > 0 ? null : new RegExp(`^${out}$`);
}

/** A path the glob takes, made up: its folders filled in with `deep`, its stars with x. */
const filled = (glob: string, deep: string): string => glob.replace(/[?*]\([^()]*\)/g, '').replace(/[@+]\(([^()|]*)[^()]*\)/g, '$1').replace(/\[!?(.)[^\]]*\]/g, '$1').replaceAll('**/', deep).replace(/\*+|\?/g, 'x');

const NAMES = ['x', 'x.test', 'x.spec', 'x.steps'].flatMap((name) => ['ts', 'tsx', 'mts', 'js', 'jsx', 'mjs'].map((ending) => `${name}.${ending}`));

const listOf = (value: string | readonly string[] | undefined): readonly string[] => (value === undefined ? [] : typeof value === 'string' ? [value] : value);
const some = (paths: string[]): string => `${paths.slice(0, 5).join(', ')}${paths.length > 5 ? ` and ${paths.length - 5} more` : ''}`;

export interface AgreeOptions {
  /** the app's folder (default: where the tests run) */
  root?: string;
  /** its files, by their path from the root (default: what git tracks and what is new) */
  files?: readonly string[];
}

/**
 * Where the config of the short run and the app's vitest config part, a line each; none when they agree. isTest is held to test.include (each project's too) over the
 * app's files and made-up ones in every folder of the app and of the globs; every setupFiles and globalSetup entry must be one setUp names. What test.exclude takes away
 * is left alone either way, as it may differ from run to run. An alias is not compared.
 */
export function disagreements(config: Pick<ReachedConfig, 'isTest' | 'setUp'>, vitest: VitestSettings, { root = process.cwd(), files = checkoutFiles(root) }: AgreeOptions = {}): string[] {
  const said: string[] = [];
  const top = vitest.test ?? {};
  /** each set of globs that takes files, and what it leaves out */
  const takers: { include: readonly string[]; exclude: readonly string[] }[] = [];
  const setUps = new Set([...listOf(top.setupFiles), ...listOf(top.globalSetup)]);
  if (!top.projects) takers.push({ include: top.include ?? VITEST_INCLUDE, exclude: top.exclude ?? [] });
  for (const [i, given] of (top.projects ?? []).entries()) {
    const project = given as { extends?: unknown; root?: unknown; test?: VitestTest & { root?: unknown; dir?: unknown } };
    const own = project?.test;
    if (typeof given !== 'object' || !own || typeof project.extends === 'string' || project.root || own.root || own.dir) {
      said.push(`project ${i + 1} of the vitest config (${typeof given === 'string' ? given : 'not a plain object, or with a root of its own'}) cannot be compared here`);
      continue;
    }
    const from: VitestTest = project.extends === true ? top : {};
    const include = [...(from.include ?? []), ...(own.include ?? [])];
    takers.push({ include: from.include || own.include ? include : VITEST_INCLUDE, exclude: [...(from.exclude ?? []), ...(own.exclude ?? [])] });
    for (const file of [...listOf(own.setupFiles), ...listOf(own.globalSetup)]) setUps.add(file);
  }

  const read = (glob: string): RegExp[] =>
    braces(glob.replace(/^\.\//, '')).flatMap((one) => {
      const found = pattern(one);
      if (!found) said.push(`the glob ${glob} cannot be compared here`);
      return found ?? [];
    });
  const patterns = takers.map(({ include, exclude }) => ({ takes: include.flatMap(read), leaves: exclude.flatMap(read) }));
  const taken = (path: string): boolean => patterns.some(({ takes, leaves }) => takes.some((t) => t.test(path)) && !leaves.some((l) => l.test(path)));
  const named = (path: string): boolean => patterns.some(({ takes }) => takes.some((t) => t.test(path)));

  const madeUp = takers.flatMap(({ include }) => include.flatMap((glob) => braces(glob.replace(/^\.\//, '')))).flatMap((glob) => ['', 'deep/er/'].map((deep) => filled(glob, deep)));
  const folders = new Set(['']);
  for (const path of [...files, ...madeUp]) for (let at = posix.dirname(path); at !== '.' && !folders.has(`${at}/`); at = posix.dirname(at)) folders.add(`${at}/`);
  const paths = [...new Set([...madeUp, ...files, ...[...folders].flatMap((folder) => NAMES.map((name) => folder + name))])];
  const missed = paths.filter((path) => taken(path) && !config.isTest(path));
  const extra = paths.filter((path) => config.isTest(path) && !named(path));
  if (missed.length > 0) said.push(`isTest does not take what the vitest config runs: ${some(missed)}`);
  if (extra.length > 0) said.push(`isTest takes what no include glob of the vitest config does: ${some(extra)}`);

  const there = new Set(files);
  for (const entry of setUps) {
    const path = isAbsolute(entry) ? relative(root, entry).replaceAll('\\', '/') : posix.normalize(entry);
    const file = relativeImports()(`/${path}`, '', (p) => there.has(p));
    if (file === null && !/^[./]/.test(entry) && !folders.has(`${posix.dirname(path)}/`)) continue; // a package, not a file of the app
    if (!isSetUp(config, file ?? path)) said.push(`setUp does not name ${file ?? path}, a set-up file of the vitest config`);
  }
  return said;
}
