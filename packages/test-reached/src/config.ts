// What an app says of itself; everything else here is the same for every app.
import type { Ask } from './reach.js';

export interface ReachedConfig extends Pick<Ask, 'isTest' | 'isCode' | 'isScript' | 'byNameOnly' | 'notARead'> {
  /** the files every test stands on: the configs and the set-up files, each as its whole path or as a pattern. A change to one, or to what one imports at run time, brings the whole suite */
  setUp: readonly (string | RegExp)[];
  /** vitest's resolve.alias: a whole name, or the start of one that ends in '/', to a path from the root (a file without its ending). The files it stands for are stood on too */
  alias?: Record<string, string>;
  /** what the set-up files import and does not bring the whole suite, as only a few tests stand on it */
  onlySome?: readonly string[];
  /** the test files that run a real build: in each stage they get a run of their own, after the others */
  buildFiles?: readonly string[];
  /** the smoke list, a path a line: these always run, and first */
  smoke: string;
  /** the list of the tests that turned a landing red before, a path a line: a reached one runs before the rest */
  failedBefore: string;
  /** environment variables for every vitest run */
  env?: Record<string, string>;
  /** more of them for the runs of the build files */
  buildEnv?: Record<string, string>;
}

/** Whether a changed file is one `setUp` names. */
export const isSetUp = ({ setUp }: Pick<ReachedConfig, 'setUp'>, file: string): boolean => setUp.some((s) => (typeof s === 'string' ? s === file : s.test(file)));
