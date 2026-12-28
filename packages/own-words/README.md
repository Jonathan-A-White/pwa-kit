# @pwa-kit/own-words

What a screen may say of a caught error: the error's own text when it was written for the person, else the plain words of the place
that caught it. A database, browser or code error reads to the person as technical words, so it is never shown. No dependencies, no
React, no DOM.

```ts
import { ownWords } from 'pwa-kit/own-words';
```

<!-- toc -->

- [A catch, before and after](#a-catch-before-and-after)
- [What is technical](#what-is-technical)
- [A place whose plain words blame someone else](#a-place-whose-plain-words-blame-someone-else)
- [Another realm, a second copy](#another-realm-a-second-copy)

<!-- /toc -->

## A catch, before and after

Before: whatever was thrown goes to the screen, `Cannot read properties of undefined (reading 'id')` as much as
`This list is full.`

```ts
try {
  await saveList(list);
} catch (err) {
  setMessage((err as Error).message);
}
```

After:

```ts
try {
  await saveList(list);
} catch (err) {
  console.error(err); // ownWords logs nothing: the catch does
  setMessage(ownWords(err, 'The list was not saved.'));
}
```

`throw new Error('This list is full.')` still reads `This list is full.`; anything technical reads `The list was not saved.`

- **Log in the catch.** `ownWords` logs nothing, so without `console.error(err)` a hidden text is lost.
- **A fallback must be true of every error that can reach it.** `The server did not answer.` is wrong when it was the database that
  failed. Say what did not happen (`The list was not saved.`), or pass the words for a technical error as the third argument.

## What is technical

| Thrown | `ownWords(err, plain)` | `isTechnical(err)` |
| --- | --- | --- |
| `new Error('words')`, or an error class of the app's own | its own text | no |
| a `DOMException` | `plain` | yes |
| a `TypeError`, `RangeError`, `ReferenceError`, `SyntaxError`, `EvalError` or `URIError`, or a class built on one | `plain` | yes |
| a Dexie error, `BulkError` and `ModifyError` among them | `plain` | yes |
| an `Error` with no text, or only spaces | `plain` | yes |
| a string, `undefined`, anything that is no `Error` | `plain` | no |

`fetch` throws a `TypeError` when the network is down, and an abort or a timeout is a `DOMException`, so both are technical. Code
that calls a server catches them there and throws its own `Error` with words for the person.

Every error an app words itself is taken at its word, so do not build one out of another's text
(`new Error('Not saved: ' + err.message)`): that shows the technical words again.

## A place whose plain words blame someone else

`isTechnical` is for a place that must say the phone failed, not the server:

```ts
import { PHONE_FAILED, isTechnical, ownWords } from 'pwa-kit/own-words';

setMessage(ownWords(err, 'The server did not accept it.', PHONE_FAILED)); // PHONE_FAILED for a technical error
if (isTechnical(err)) showHelp('phone');
```

`PHONE_FAILED` is `This phone could not do that.` `ownWords(err, plain, phone)` gives `phone` (by default `plain`) for every error
`isTechnical` says yes to.

## Another realm, a second copy

An error is judged by its shape, never by `instanceof`: one from another frame or realm, or from a second copy of Dexie in the
bundle, is judged the same. Dexie is not imported and nothing has to be handed in. A Dexie error is known by what Dexie puts on it,
which a minifier leaves alone: `inner` beside one of Dexie's error names, or the lists of what failed on a `BulkError` or a
`ModifyError`. An app's own class named `NotFoundError` still shows its text, unless it also sets an `inner` property.
