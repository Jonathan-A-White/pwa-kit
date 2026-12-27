// The command: the options, the checkout and old commits read from git, the vitest runs stage by stage, and the replay of old landings.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { ReachedConfig } from './config.js';
import { listed, pick, readList, summary, type Picked, type Texts } from './pick.js';
import { isModule, type Ask, type Tree } from './reach.js';

/** Runs vitest on the files and gives its exit code; `build` is the run of the tests that run a real build. */
export type Run = (files: string[], build: boolean) => number | Promise<number>;

/** Runs the stages, each to its end; a red one stops the next. The exit code is the red stage's, or 0. */
export async function runStages({ stages, buildFiles }: Pick<Picked, 'stages' | 'buildFiles'>, run: Run, say: (line: string) => void): Promise<number> {
  const build = new Set(buildFiles);
  for (const [i, stage] of stages.entries()) {
    const files = stage.files.map((f) => f.file);
    if (files.length === 0) continue;
    say(`test:reached: stage ${i + 1} of ${stages.length}, ${stage.name}: ${files.length} test files`);
    const began = performance.now();
    let red = 0;
    for (const [part, ofBuild] of [[files.filter((f) => !build.has(f)), false], [files.filter((f) => build.has(f)), true]] as const) {
      if (part.length > 0) red = (await run(part, ofBuild)) || red;
    }
    say(`test:reached: stage ${i + 1} ${red ? 'RED' : 'green'} after ${Math.round((performance.now() - began) / 1000)} s`);
    if (red) {
      const left = stages.slice(i + 1).reduce((n, s) => n + s.files.length, 0);
      if (left > 0) say(`test:reached: ${left} test files of the later stages were not run`);
      return red;
    }
  }
  return 0;
}

/** The app's own vitest, in the app's folder. */
const vitestIn = (root: string, { env, buildEnv }: ReachedConfig): Run => (files, build) => {
  // under MW_TIMING (pwa-kit/test-preset) the vitest config may leave a file out, and a stage left empty by that is no failure
  const none = process.env.MW_TIMING ? ['--passWithNoTests'] : [];
  return spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...none, ...files], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env, ...(build ? buildEnv : {}) } }).status ?? 1;
};

// ---- the replay of old landings

/** A landing that was red, as a replay file holds it (an array of them, in JSON). */
export interface Landing {
  /** its number or name */
  batch: number | string;
  base: string;
  tip: string;
  /** the test files that failed */
  failed: string[];
  /** those of them the change could not have reached */
  out_of_reach: string[];
}

export interface Chosen {
  selected: ReadonlySet<string>;
  whole: boolean;
  of: number;
}

/** What the rule would have caught of each landing; `choose` gives null when the landing's commits are gone. */
export function replayReport(landings: readonly Landing[], choose: (landing: Landing) => Chosen | null): { lines: string[]; code: number } {
  const lines: string[] = [];
  const [out, missed, gone]: string[][] = [[], [], []];
  let caught = 0;
  for (const landing of landings) {
    const chosen = choose(landing);
    if (!chosen) {
      gone.push(`  commits gone  ${landing.batch}`);
      continue;
    }
    const not = landing.failed.filter((file) => !chosen.selected.has(file));
    const fault = not.filter((file) => !landing.out_of_reach.includes(file));
    lines.push(`  ${landing.batch}  ${chosen.whole ? 'whole suite' : `${chosen.selected.size} of ${chosen.of}`}  selected ${landing.failed.length - not.length} of ${landing.failed.length} failed`);
    if (fault.length > 0) missed.push(`  MISSED  ${landing.batch}  ${fault.join(' ')}`);
    else if (landing.out_of_reach.length === 0) caught++;
    if (landing.out_of_reach.length > 0) out.push(`  out of reach  ${landing.batch}  ${landing.out_of_reach.map((file) => (chosen.selected.has(file) ? `${file} (selected now)` : file)).join(' ')}`);
  }
  const total = `${landings.length} landings: ${caught} caught, ${out.length} out of reach, ${missed.length} MISSED${gone.length > 0 ? `, ${gone.length} gone` : ''}`;
  return { lines: [...lines, ...gone, ...out, ...missed, total], code: missed.length > 0 ? 1 : 0 };
}

// ---- git

const MB = 1024 * 1024;

function gitIn(root: string) {
  const git = (args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * MB, stdio: ['ignore', 'pipe', 'ignore'] });
  const orNull = (args: string[]): string | null => {
    try {
      return git(args);
    } catch {
      return null;
    }
  };

  /** What git tracks and what is new, not what it ignores. */
  const checkoutFiles = (): string[] =>
    [...new Set(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0'))].filter((file) => file && existsSync(join(root, file))).sort();

  /** A commit's files: the modules `parsed` does not hold yet are read in one call, as a process a file takes minutes over many commits. */
  const commitTree = (commit: string, isCode: (path: string) => boolean, parsed: NonNullable<Ask['parsed']>): Tree => {
    const blobs = new Map(
      git(['ls-tree', '-r', '-z', commit]).split('\0').filter(Boolean).map((line) => {
        const [info, path] = line.split('\t');
        return [path, info.split(' ')[2]] as const;
      }),
    );
    const wanted = [...blobs].filter(([path, blob]) => isCode(path) && !parsed.has(`${path}:${blob}`));
    const out = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: wanted.map(([, blob]) => `${blob}\n`).join(''), maxBuffer: 1024 * MB });
    const texts = new Map<string, string>();
    let at = 0;
    for (const [path] of wanted) {
      const head = out.indexOf(10, at); // '<id> blob <size>', then the text and a newline
      const size = Number(out.toString('utf8', at, head).split(' ')[2]);
      texts.set(path, out.toString('utf8', head + 1, head + 1 + size));
      at = head + size + 2;
    }
    return { files: [...blobs.keys()], key: (path) => blobs.get(path)!, read: (path) => texts.get(path)! };
  };

  return { git, orNull, checkoutFiles, commitTree };
}

/** The files of a checkout, as git sees them, by their path from its root. */
export const checkoutFiles = (root: string): string[] => gitIn(root).checkoutFiles();

/** Picks for a landing of the past as the rule does now; the smoke list is left out, so a catch is the rule's own. */
function chooserIn(root: string, config: ReachedConfig): (landing: Landing) => Chosen | null {
  const { git, orNull, commitTree } = gitIn(root);
  const parsed: NonNullable<Ask['parsed']> = new Map();
  return ({ base, tip }) => {
    if ([base, tip].some((c) => orNull(['cat-file', '-e', `${c}^{commit}`]) === null)) return null;
    const changed = git(['diff', '--name-only', '--no-renames', '-z', base, tip]).split('\0').filter(Boolean);
    const texts: Texts = { before: (path) => orNull(['show', `${base}:${path}`]), after: (path) => orNull(['show', `${tip}:${path}`]) };
    const p = pick(config, { tree: commitTree(tip, config.isCode ?? isModule, parsed), changed, named: [], smoke: [], failedBefore: [], texts, parsed });
    return { selected: new Set(p.stages.flatMap((s) => s.files.map((f) => f.file))), whole: p.whole.length > 0, of: p.of };
  };
}

// ---- the command

const USAGE = `usage: npm run test:reached -- <changed files> [--list] [--base <ref>]
       npm run test:reached -- --replay <file>
  every changed file of a branch: npm run test:reached -- $(git diff --name-only --no-renames origin/main...)`;

export interface Around {
  /** the app's folder, the top of its git checkout (default: where the command runs) */
  root?: string;
  /** takes each line (default: the console) */
  say?: (line: string) => void;
  /** runs the test files (default: the app's own vitest) */
  run?: Run;
}

/** The whole command, from its arguments to its exit code: 0 green, a red stage's own code, 2 for a wrong use. */
export async function testReached(config: ReachedConfig, argv: readonly string[] = process.argv.slice(2), { root = process.cwd(), say, run = vitestIn(root, config) }: Around = {}): Promise<number> {
  const tell = say ?? console.log;
  const wrong = (why?: string): number => {
    (say ?? console.error)(why ? `${why}\n${USAGE}` : USAGE);
    return 2;
  };
  const given: string[] = [];
  const options: Record<string, string | undefined> = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--list') options.list = 'yes';
    else if (argv[i] === '--replay' || argv[i] === '--base') options[argv[i].slice(2)] = argv[++i] ?? '';
    else if (argv[i].startsWith('--')) return wrong(`unknown: ${argv[i]}`);
    else given.push(relative(root, resolve(root, argv[i])).replaceAll('\\', '/'));
  }
  const text = (path: string): string => readFileSync(join(root, path), 'utf8');
  if (options.replay !== undefined) {
    if (!options.replay) return wrong();
    const { lines, code } = replayReport(JSON.parse(readFileSync(resolve(root, options.replay), 'utf8')) as Landing[], chooserIn(root, config));
    tell(lines.join('\n'));
    return code;
  }
  if (given.length === 0) return wrong();
  const { orNull } = gitIn(root);
  const base = options.base ?? ['origin/main', 'main'].map((ref) => orNull(['merge-base', 'HEAD', ref])?.trim()).find(Boolean);
  const texts: Texts = {
    before: (path) => (base ? orNull(['show', `${base}:${path}`]) : null),
    after: (path) => (existsSync(join(root, path)) ? text(path) : null),
  };
  const p = pick(config, { tree: { files: checkoutFiles(root), read: text }, changed: given, named: given.filter(config.isTest), smoke: readList(text(config.smoke)), failedBefore: readList(text(config.failedBefore)), texts });
  tell((options.list ? listed(p) : summary(p)).join('\n'));
  return options.list ? 0 : runStages(p, run, tell);
}
