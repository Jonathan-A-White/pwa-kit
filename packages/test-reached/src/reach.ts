// Which tests a list of changed files can reach: a tree of files, an import resolver and the changed files in, the test files out. It knows
// nothing of the app; what is the app's own comes in as an argument.
//
// Two ways a module depends on a file:
//   - it IMPORTS it at run time (import, export from, import(), require(), vi.mock(), import.meta.glob); a type-only import is erased, so it is not followed;
//   - it READS it: a string in the module names the file, or a folder the file is under (what `vitest related` cannot see). A script named exactly (`isScript`) may be run by the module, so what IT imports counts too.
// A string in a comment is no read, nor is one that starts with '/' (an address of the site, or a place outside the tree). A path built from pieces is seen when the pieces are strings side by side in join() or resolve(), or the start of a template; one built from other values is not.
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import ts from 'typescript';

export interface Tree {
  /** every file, as a path from the root with forward slashes */
  files: readonly string[];
  read: (path: string) => string;
  /** a key that is the same for the same content (a git blob id), so a module is parsed once over many trees */
  key?: (path: string) => string;
}

/** The files under a folder, without node_modules, dist and dot folders. */
export function folderTree(root: string): Tree {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (!entry.isDirectory()) files.push(path);
      else if (!entry.name.startsWith('.') && entry.name !== 'node_modules' && entry.name !== 'dist') walk(path);
    }
  };
  walk('');
  return { files: files.sort(), read: (path) => readFileSync(join(root, path), 'utf8') };
}

/** The file an import names, or null for a package. `has` says whether a file is there. */
export type Resolve = (specifier: string, from: string, has: (path: string) => boolean) => string | null;

const ENDINGS = ['', '.ts', '.tsx', '.js', '.mjs', '.jsx', '.json', '/index.ts', '/index.tsx', '/index.js', '.d.ts', '.d.mts'];

/** The usual resolver: a relative path or one from the root ('/src/x'), a name in `alias` (a whole specifier, or a start of one that ends in '/'), any ending left off, `?raw` and the like dropped. */
export function relativeImports(alias: Record<string, string> = {}): Resolve {
  return (specifier, from, has) => {
    const bare = specifier.replace(/[?#].*$/, '');
    const start = Object.keys(alias).find((a) => bare === a || (a.endsWith('/') && bare.startsWith(a)));
    let base: string;
    if (start !== undefined) base = alias[start] + bare.slice(start.length);
    else if (bare.startsWith('.')) base = posix.join(posix.dirname(from), bare);
    else if (bare.startsWith('/')) base = bare.slice(1);
    else return null;
    const found = ENDINGS.find((ending) => has(base + ending));
    if (found !== undefined) return base + found;
    // './x.js' written for x.ts
    const source = base.replace(/\.(m?)js(x?)$/, '.$1ts$2');
    return source !== base && has(source) ? source : null;
  };
}

/** What one module's text says it depends on, before any tree is looked at. */
export interface Mentions {
  imports: string[];
  /** strings that may be a path */
  paths: string[];
  /** starts of a path, from a template or a concatenation: 'data/x/part-' */
  starts: string[];
  /** import.meta.glob patterns; one starting with '!' takes files away */
  globs: string[][];
  /** words in a module that lists folders, given to join(), or that begin a template: the name of a top folder is a path there, and nowhere else ('src' and 'data' are common words) */
  words: string[];
}

const PATHLIKE = /^[\w@.()+\-/]+$/;
const MODULE_CALLS = new Set(['mock', 'doMock', 'importActual', 'importMock', 'unmock', 'requireActual']);
const JOINS = new Set(['join', 'resolve']);
const SCANS = /^(readdir(Sync)?|opendir(Sync)?|glob(Sync)?)$/;
const COMMANDS = /^(exec|spawn)(File)?(Sync)?$/;
/** The module's own folder, as a name in it. */
const isOwnFolder = (node: ts.Node): boolean => ts.isIdentifier(node) && node.text === '__dirname';

const textOf = (node: ts.Node | undefined): string | null => (node && ts.isStringLiteralLike(node) ? node.text : null);
const calleeName = (call: ts.CallExpression): string => (ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : '');

/** Reads a module's text once. */
export function mentionsOf(path: string, text: string): Mentions {
  const out: Mentions = { imports: [], paths: [], starts: [], globs: [], words: [] };
  const kind = /\.[jt]sx$/.test(path) ? ts.ScriptKind.TSX : /\.m?js$/.test(path) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, kind);
  const loose: string[] = [];
  let scans = false;
  let ownFolder = false;
  const note = (value: string): void => {
    if (value.length > 200 || !PATHLIKE.test(value) || value.startsWith('/')) return;
    if (value.includes('/') || /(\w|^)\.\w+$/.test(value)) out.paths.push(value);
    else loose.push(value);
  };
  const start = (value: string): void => {
    if (!PATHLIKE.test(value) || value.startsWith('/')) return;
    if (!value.includes('/')) out.words.push(value);
    else if (value.endsWith('/')) out.paths.push(value);
    else out.starts.push(value);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const from = textOf(node.moduleSpecifier);
      if (from !== null && !node.importClause?.isTypeOnly) out.imports.push(from);
      return;
    }
    if (ts.isExportDeclaration(node)) {
      const from = textOf(node.moduleSpecifier);
      if (from !== null && !node.isTypeOnly) out.imports.push(from);
      return;
    }
    if (ts.isTypeNode(node)) return;
    if (ts.isCallExpression(node)) {
      const name = calleeName(node);
      const first = textOf(node.arguments[0]);
      if (first !== null && (node.expression.kind === ts.SyntaxKind.ImportKeyword || name === 'require' || MODULE_CALLS.has(name))) {
        out.imports.push(first);
        node.arguments.slice(1).forEach(visit);
        return;
      }
      if (name === 'glob' && ts.isPropertyAccessExpression(node.expression) && ts.isMetaProperty(node.expression.expression)) {
        const given = node.arguments[0];
        const patterns = given && ts.isArrayLiteralExpression(given) ? given.elements.map(textOf) : [textOf(given)];
        out.globs.push(patterns.filter((p) => p !== null));
        return;
      }
      if (SCANS.test(name)) scans = true;
      // a command line: its words are the paths it is given
      if (COMMANDS.test(name) && first !== null && first.includes(' ')) first.split(/\s+/).forEach(note);
      if (JOINS.has(name)) {
        // the strings side by side are one path: join(root, 'docs', 'x.md') reads docs/x.md, not all of docs/
        let run: string[] = [];
        const end = (): void => {
          const path = run.length > 0 ? posix.join(...run) : '';
          if (path === '.') ownFolder ||= run[0] === '.';
          else if (path && run[0] === '.' && !path.startsWith('.')) note(`./${path}`);
          else if (path) {
            if (!path.includes('/')) out.words.push(path);
            note(path);
          }
          run = [];
        };
        for (const arg of node.arguments) {
          const piece = isOwnFolder(arg) ? '.' : textOf(arg);
          if (piece !== null) run.push(piece);
          else {
            if (ts.isTemplateExpression(arg) && run.length > 0 && arg.head.text) start(posix.join(...run, arg.head.text));
            end();
            visit(arg);
          }
        }
        end();
        visit(node.expression);
        return;
      }
    }
    if (ts.isTemplateExpression(node)) {
      if (node.head.text) start(node.head.text);
      // `${root}/scripts/x.ts`: what follows the first value may be a path from the root
      else if (node.templateSpans[0].literal.text.startsWith('/')) (node.templateSpans.length === 1 ? note : start)(node.templateSpans[0].literal.text.slice(1));
      node.templateSpans.forEach((span) => visit(span.expression));
      return;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = textOf(node.left);
      if (left !== null) {
        start(left);
        visit(node.right);
        return;
      }
    }
    const text = textOf(node);
    if (text !== null) {
      note(text);
      if (/\bls-files\b/.test(text)) scans = true;
    }
    if (isOwnFolder(node)) ownFolder = true;
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (scans) out.words.push(...loose);
  if (scans && ownFolder) out.paths.push('./');
  return out;
}

/** A glob of import.meta.glob as a pattern over paths from the root: `**`, `*`, `?` and `{a,b}`. */
function globPattern(glob: string, from: string): RegExp {
  const path = glob.startsWith('/') ? glob.slice(1) : posix.join(posix.dirname(from), glob);
  const source = path.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\*\*\/|\*\*|\*|\?|\{|\}|,/g, (m) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]', '{': '(?:', '}': ')', ',': '|' })[m] ?? m);
  return new RegExp(`^${source}$`);
}

const CODE = /\.(tsx?|m?jsx?|mts)$/;
/** What is read as a module when the app does not say. */
export const isModule = (path: string): boolean => CODE.test(path);

/** A module's mentions, from `parsed` when the same content was read before (a commit's tree may then give no text for it). */
function mentionsIn(tree: Tree, path: string, parsed: Map<string, Mentions>): Mentions {
  const key = tree.key?.(path);
  const mentions = (key !== undefined ? parsed.get(`${path}:${key}`) : undefined) ?? mentionsOf(path, tree.read(path));
  if (key !== undefined) parsed.set(`${path}:${key}`, mentions);
  return mentions;
}

/**
 * The files `roots` run by importing them, through other modules too, the roots among them. A file of `stop` is left out and not followed; a file of `changed`
 * that the tree no longer holds is still what its importers ask for. Only imports count, not a path a module names.
 */
export function importedBy({ tree, resolve, roots, changed = [], stop = new Set(), parsed = new Map() }: Pick<Ask, 'tree' | 'resolve' | 'parsed'> & { roots: readonly string[]; changed?: readonly string[]; stop?: ReadonlySet<string> }): Set<string> {
  const here = new Set(tree.files);
  const known = new Set([...tree.files, ...changed]);
  const has = (path: string): boolean => known.has(path);
  const found = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const path = queue.pop()!;
    if (found.has(path) || stop.has(path)) continue;
    found.add(path);
    if (!here.has(path) || !CODE.test(path)) continue;
    for (const specifier of mentionsIn(tree, path, parsed).imports) {
      const to = resolve(specifier, path, has);
      if (to !== null) queue.push(to);
    }
  }
  return found;
}

export interface Ask {
  tree: Tree;
  resolve: Resolve;
  changed: readonly string[];
  isTest: (path: string) => boolean;
  /** the files read as modules (default: every .ts, .tsx, .js, .mjs) */
  isCode?: (path: string) => boolean;
  /** the code files a module that names them may run (default: every one) */
  isScript?: (path: string) => boolean;
  /** the changed files only a module that names the file itself reads, not one that names its folder: a file every landing writes */
  byNameOnly?: (path: string) => boolean;
  /** a path a module names but whose contents change nothing it does: a folder it only hashes, to name a cache */
  notARead?: (module: string, named: string) => boolean;
  /** kept from one ask to the next, so a module with the same key is parsed once */
  parsed?: Map<string, Mentions>;
}

export interface Reached {
  /** each test a change reaches, and why, in the order of its path */
  tests: Map<string, string>;
  /** the changed files no test reaches */
  unreached: string[];
}

export function reach({ tree, resolve, changed, isTest, isCode = isModule, isScript = isCode, byNameOnly = () => false, notARead = () => false, parsed = new Map() }: Ask): Reached {
  const here = new Set(tree.files);
  // a file the change took away is still what its importers ask for
  const known = new Set([...tree.files, ...changed]);
  const has = (path: string): boolean => known.has(path);
  const top = new Set([...known].filter((f) => f.includes('/')).map((f) => f.slice(0, f.indexOf('/'))));
  const code = tree.files.filter(isCode);
  const folders = new Set<string>();
  for (const file of known) for (let at = posix.dirname(file); at !== '.' && !folders.has(at); at = posix.dirname(at)) folders.add(at);
  /** A path from the root: './x' and '../x' are beside the module when that is there, and from the root (where a test runs) when it is not. */
  const placed = (value: string, module: string): string => {
    if (!value.startsWith('.')) return posix.normalize(value);
    const beside = posix.join(posix.dirname(module), value);
    const fromRoot = posix.normalize(value);
    const there = (path: string): boolean => has(path.replace(/\/+$/, '')) || folders.has(path.replace(/\/+$/, ''));
    if (value.startsWith('..') || there(beside)) return beside;
    // a dot file is no './x'; and what is in neither place is beside the module when its folder is
    return !value.startsWith('./') || there(fromRoot) || !folders.has(posix.dirname(beside)) ? fromRoot : beside;
  };

  const importers = new Map<string, Set<string>>(); // file -> the modules that import it, or run it by its path
  const loads = new Map<string, Set<string>>(); // the same, forwards
  const readers = new Map<string, Set<string>>(); // a path, or a bare file name -> the modules that name it
  const starts: [string, string][] = [];
  const add = (map: Map<string, Set<string>>, key: string, value: string): void => void (map.get(key) ?? map.set(key, new Set()).get(key)!).add(value);
  const edge = (from: string, to: string): void => {
    if (from === to) return;
    add(importers, to, from);
    add(loads, from, to);
  };

  for (const path of code) {
    const mentions = mentionsIn(tree, path, parsed);
    for (const specifier of mentions.imports) {
      const to = resolve(specifier, path, has);
      if (to !== null) edge(path, to);
    }
    for (const globs of mentions.globs) {
      const wanted = globs.filter((g) => !g.startsWith('!')).map((g) => globPattern(g, path));
      const not = globs.filter((g) => g.startsWith('!')).map((g) => globPattern(g.slice(1), path));
      for (const file of known) if (wanted.some((w) => w.test(file)) && !not.some((n) => n.test(file))) edge(path, file);
    }
    const named = (value: string): void => {
      const clean = value.replace(/\/+$/, '');
      if (!clean || clean === '.' || clean.startsWith('..') || notARead(path, clean)) return;
      add(readers, clean, path);
      if (clean.includes('/') && has(clean) && isCode(clean) && isScript(clean)) edge(path, clean);
    };
    for (const value of mentions.paths) named(placed(value, path));
    for (const value of mentions.words) if (top.has(value)) named(value);
    for (const value of mentions.starts) starts.push([placed(value, path), path]);
  }

  /** The modules that name the file, its name alone, or a folder it is under. */
  const readersOf = (file: string): Set<string> => {
    const found = new Set<string>(readers.get(posix.basename(file)));
    if (byNameOnly(file)) return new Set([...found, ...(readers.get(file) ?? [])]);
    for (let at = file; at !== '.'; at = posix.dirname(at)) for (const m of readers.get(at) ?? []) found.add(m);
    for (const [begin, m] of starts) if (file.startsWith(begin)) found.add(m);
    return found;
  };

  // backwards from the changed files, the nearest first; `why` keeps the last step of the way
  const why = new Map<string, string>();
  const reason = new Map<string, string>();
  let queue: string[] = [];
  const meet = (module: string, says: string, last: string): void => {
    if (reason.has(module) || !here.has(module)) return;
    reason.set(module, says);
    why.set(module, last);
    queue.push(module);
  };
  const changedReaders = new Map(changed.map((file) => [file, readersOf(file)] as const));
  for (const file of changed) meet(file, 'changed', '');
  for (const file of changed) {
    for (const m of importers.get(file) ?? []) meet(m, `imports ${file}`, `${m}, which imports ${file}`);
    for (const m of changedReaders.get(file) ?? []) meet(m, `reads ${file}`, `${m}, which reads ${file}`);
  }
  while (queue.length > 0) {
    const now = queue;
    queue = [];
    for (const module of now) {
      const last = why.get(module) || `${module}, which changed`;
      for (const m of importers.get(module) ?? []) meet(m, `loads ${last}`, last);
    }
  }
  const tests = new Map([...reason].filter(([file]) => isTest(file)).sort(([a], [b]) => (a < b ? -1 : 1)));

  // a changed file is reached when some test loads it, or loads a module that names it
  const loaded = new Set(tree.files.filter(isTest));
  const stack = [...loaded];
  while (stack.length > 0) {
    for (const to of loads.get(stack.pop()!) ?? []) {
      if (loaded.has(to)) continue;
      loaded.add(to);
      stack.push(to);
    }
  }
  const unreached = changed.filter((file) => !loaded.has(file) && ![...(changedReaders.get(file) ?? [])].some((m) => loaded.has(m)));
  return { tests, unreached };
}
