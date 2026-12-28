// What a screen may say of a caught error. A thrown thing is judged by its shape, never by `instanceof`, so an error from
// another realm, or from a second copy of a library in the bundle, is judged as one from here. It imports nothing.

/** A sentence for `phone`: what a screen says when the phone itself failed and the place has no better words. */
export const PHONE_FAILED = 'This phone could not do that.';

/** The errors the language throws: the code broke, so their text is technical. */
const LANGUAGE_ERRORS = ['TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'EvalError', 'URIError'];

/** The names Dexie puts on its errors. An app may use one for its own class, so a name alone does not make an error Dexie's. */
const DEXIE_NAMES = new Set(
  [
    'Modify', 'Bulk', 'OpenFailed', 'VersionChange', 'Schema', 'Upgrade', 'InvalidTable', 'MissingAPI', 'NoSuchDatabase',
    'InvalidArgument', 'SubTransaction', 'Unsupported', 'Internal', 'DatabaseClosed', 'PrematureCommit', 'ForeignAwait',
    'Unknown', 'Constraint', 'Data', 'TransactionInactive', 'ReadOnly', 'Version', 'NotFound', 'InvalidState', 'InvalidAccess',
    'Abort', 'Timeout', 'QuotaExceeded', 'DataClone',
  ].map((name) => `${name}Error`),
);

/** The `name` each prototype behind a thing gives itself: ['RangeError', 'Error'] for a RangeError of any realm. */
function kinds(err: object): string[] {
  const names: string[] = [];
  for (let proto: object | null = Object.getPrototypeOf(err); proto; proto = Object.getPrototypeOf(proto)) {
    // the descriptor, not proto.name: DOMException's name is a getter that throws on its prototype
    const name: unknown = Object.getOwnPropertyDescriptor(proto, 'name')?.value;
    if (typeof name === 'string') names.push(name);
  }
  return names;
}

function isDomException(err: unknown): boolean {
  return Object.prototype.toString.call(err) === '[object DOMException]';
}

function isError(err: unknown): err is Error {
  return typeof err === 'object' && err !== null && (kinds(err).includes('Error') || isDomException(err));
}

/**
 * A Dexie error, told by what Dexie itself puts on one, which a minifier leaves alone: `inner` beside one of its names, or the
 * lists of what failed on a BulkError and a ModifyError (whose name is only 'Error').
 */
function isDexieError(err: Error): boolean {
  const has = (key: string): boolean => Object.prototype.hasOwnProperty.call(err, key);
  return (has('inner') && DEXIE_NAMES.has(err.name)) || (has('failures') && (has('failuresByPos') || has('failedKeys')));
}

/**
 * Whether an error's text is not for the person: a DOMException, one of the language's errors (or a class built on one), a
 * Dexie error, or an error with no text. False for an error somebody worded, and for a thing that is no error at all.
 */
export function isTechnical(err: unknown): boolean {
  if (!isError(err)) return false;
  if (isDomException(err) || kinds(err).some((kind) => LANGUAGE_ERRORS.includes(kind)) || isDexieError(err)) return true;
  return typeof err.message !== 'string' || err.message.trim() === '';
}

/**
 * The error's own text when it was written for the person (a plain Error the app throws, or an error class of the app's own),
 * else `plain`, the words of the place that caught it. A technical error reads as `phone`, for a place whose `plain` blames
 * someone else, or as `plain` when none is given. It does not log: the caller's catch does.
 */
export function ownWords(err: unknown, plain: string, phone: string = plain): string {
  if (isTechnical(err)) return phone;
  return isError(err) ? err.message : plain;
}
