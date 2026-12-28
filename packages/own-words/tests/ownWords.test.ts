import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { Dexie } from 'dexie';
import { describe, expect, it } from 'vitest';
import { PHONE_FAILED, isTechnical, ownWords } from '../src/index.js';

const PLAIN = 'That could not be saved.';

/** What a call rejects with: the real thing Dexie throws, not one made by hand. */
async function caught(work: () => PromiseLike<unknown>): Promise<unknown> {
  try {
    await work();
  } catch (err) {
    return err;
  }
  throw new Error('nothing was thrown');
}

let dbs = 0;
async function open(): Promise<Dexie> {
  const db = new Dexie(`own-words-test-${++dbs}`);
  db.version(1).stores({ notes: 'id, &tag' });
  await db.open();
  await db.table('notes').bulkAdd([{ id: 1, tag: 'a' }, { id: 2, tag: 'b' }]);
  return db;
}

const thrownByDexie: Array<[string, (db: Dexie) => PromiseLike<unknown>]> = [
  ['ConstraintError', (db) => db.table('notes').add({ id: 1 })],
  ['BulkError', (db) => db.table('notes').bulkAdd([{ id: 1 }])],
  // a ModifyError, whose name is only 'Error': the second row breaks the unique index
  ['Error', (db) => db.table('notes').toCollection().modify({ tag: 'c' })],
  ['DataError', (db) => db.table('notes').add({ other: true })],
  ['InvalidTableError', async (db) => db.table('nothing').toArray()],
  [
    'DatabaseClosedError',
    (db) => {
      db.close();
      return db.table('notes').toArray();
    },
  ],
];

describe('a Dexie error', () => {
  it.each(thrownByDexie)('%s, thrown by a real database, gives the plain words', async (name, work) => {
    const db = await open();
    const err = await caught(() => work(db));
    db.close();
    expect((err as Error).name).toBe(name);
    if (name === 'Error') expect(err).toBeInstanceOf(Dexie.ModifyError);
    expect(ownWords(err, PLAIN)).toBe(PLAIN);
    expect(isTechnical(err)).toBe(true);
  });

  it('every error class Dexie offers is technical', () => {
    const classes = Object.entries(Dexie.errnames as Record<string, string>).map(([, name]) => name);
    let judged = 0;
    for (const name of [...classes, 'ModifyError', 'BulkError']) {
      const Kind = (Dexie as unknown as Record<string, new (...args: unknown[]) => Error>)[name];
      if (!Kind) continue; // SyntaxError: Dexie has no class of its own for it
      const err = name === 'ModifyError' ? new Kind('No', [], 0, []) : name === 'BulkError' ? new Kind('No', {}) : new Kind('No');
      expect([name, isTechnical(err)]).toEqual([name, true]);
      expect([name, ownWords(err, PLAIN)]).toEqual([name, PLAIN]);
      judged++;
    }
    expect(judged).toBeGreaterThan(20);
  });

  it('from a second, minified copy of dexie in another realm is technical too', () => {
    const file = createRequire(import.meta.url).resolve('dexie').replace(/dexie(\.min)?\.m?js$/, 'dexie.min.js');
    const realm: Record<string, unknown> = { setTimeout, clearTimeout, console };
    realm['globalThis'] = realm;
    realm['self'] = realm;
    const errors = runInNewContext(
      `${readFileSync(file, 'utf-8')};
      [new Dexie.DatabaseClosedError('closed'), new Dexie.QuotaExceededError(), new Dexie.BulkError('No', {}), new Dexie.ModifyError('No', [], 0, [])]`,
      realm,
    ) as Error[];
    expect(errors).toHaveLength(4);
    for (const err of errors) {
      expect(err).not.toBeInstanceOf(Error);
      expect(isTechnical(err)).toBe(true);
      expect(ownWords(err, PLAIN)).toBe(PLAIN);
    }
  });
});

const languageErrors = [TypeError, RangeError, ReferenceError, SyntaxError, EvalError, URIError];

describe("the browser's and the language's errors", () => {
  it.each([
    ['a DOMException', new DOMException('The transaction was aborted.', 'AbortError')],
    ...languageErrors.map((Kind): [string, Error] => [`a ${Kind.name}`, new Kind('Cannot read properties of undefined')]),
    ['a class built on TypeError', new (class Mine extends TypeError {})('x is not a function')],
    ['an Error with no text', new Error('')],
    ['an Error with only spaces', new Error('  ')],
  ])('%s gives the plain words and is technical', (_what, err) => {
    expect(ownWords(err, PLAIN)).toBe(PLAIN);
    expect(isTechnical(err)).toBe(true);
  });

  it.each([...languageErrors.map((Kind) => Kind.name), 'Error'])('a %s from another realm is judged as one from here', (kind) => {
    const err: unknown = runInNewContext(`new ${kind}('The words.')`);
    expect(err).not.toBeInstanceOf(Error);
    expect(isTechnical(err)).toBe(kind !== 'Error');
    expect(ownWords(err, PLAIN)).toBe(kind === 'Error' ? 'The words.' : PLAIN);
  });

  it("a DOMException of another realm's class is technical", () => {
    // jsdom has no types, so it is required
    const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new (html: string) => { window: { DOMException: typeof DOMException } } };
    const Other = new JSDOM('').window.DOMException;
    const err = new Other('The operation was aborted.', 'AbortError');
    expect(err).not.toBeInstanceOf(DOMException);
    expect(isTechnical(err)).toBe(true);
    expect(ownWords(err, PLAIN)).toBe(PLAIN);
  });
});

describe('what is no error', () => {
  it.each([
    ['a string', 'boom'],
    ['undefined', undefined],
    ['null', null],
    ['a number', 7],
    ['an object shaped like an error', { name: 'Error', message: 'boom' }],
  ])('%s gives the plain words, and nothing says the phone failed', (_what, err) => {
    expect(ownWords(err, PLAIN)).toBe(PLAIN);
    expect(ownWords(err, PLAIN, PHONE_FAILED)).toBe(PLAIN);
    expect(isTechnical(err)).toBe(false);
  });
});

describe('words written for the person', () => {
  class RefusedError extends Error {
    constructor() {
      super('The token was not accepted.');
      this.name = 'RefusedError';
    }
  }
  // a name Dexie also uses, on an app's own class
  class NotFoundError extends Error {
    override name = 'NotFoundError';
  }

  it.each([
    ['a plain Error', new Error('No budget is connected.')],
    ["an app's own class", new RefusedError()],
    ["an app's own class named as one of Dexie's", new NotFoundError('That list is gone.')],
    ["an app's class that only calls itself TypeError", Object.assign(new Error('Pick a type.'), { name: 'TypeError' })],
  ])('%s gives its own text', (_what, err) => {
    expect(ownWords(err, PLAIN)).toBe(err.message);
    expect(ownWords(err, PLAIN, PHONE_FAILED)).toBe(err.message);
    expect(isTechnical(err)).toBe(false);
  });
});

describe('the words for a failure of the phone itself', () => {
  it('are given in place of plain, for a place whose plain words blame someone else', () => {
    expect(ownWords(new TypeError('x'), 'The server did not answer.', PHONE_FAILED)).toBe(PHONE_FAILED);
  });
});

describe('packages/own-words', () => {
  it('imports nothing and declares no dependency', () => {
    const source = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf-8');
    expect([...source.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)]).toEqual([]);
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8')) as Record<string, unknown>;
    for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) expect(pkg[k]).toBeUndefined();
  });

  it('logs nothing', () => {
    expect(readFileSync(new URL('../src/index.ts', import.meta.url), 'utf-8')).not.toMatch(/console\./);
  });
});
