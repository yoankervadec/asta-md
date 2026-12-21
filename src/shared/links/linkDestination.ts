/*
 * The link destination being typed, for link suggestions:
 *
 *   [Intro](#get|                 a heading of this document
 *   [Next](chapter-2.md#exe|      a heading of another file
 *   ![Scan](assets/sc|            a file (an image, after "![")
 *   [ref]: notes/to|              a file, in a reference definition
 *
 * Only plain destinations are understood: one written in <angle brackets>, or
 * with a space or parenthesis in it, is left alone. Paths are written as
 * `encodeLinkPath` writes them, so suggestions never need angle brackets.
 */

export interface TypedDestination {
  /** Offset in the text given where the destination starts. */
  readonly from: number
  /** After "![": an image. */
  readonly image: boolean
  /** The file part as typed (still encoded); empty for "#..." alone. */
  readonly path: string
  /** After "#": the anchor typed so far, and where it starts. Undefined: no "#" yet. */
  readonly fragment?: { readonly from: number; readonly text: string }
}

/** Characters a plain destination cannot hold. */
const PLAIN = /^[^\s()<>]*$/
/** "[label]: " at the start of a line, up to three spaces in. */
const DEFINITION = /^ {0,3}\[(?:[^\]\\]|\\.)+\]:[ \t]*/

/**
 * The destination that ends at the end of `before` (the text of a line up to the
 * cursor), if the cursor is in one; undefined otherwise.
 */
export function typedDestination(before: string): TypedDestination | undefined {
  const definition = DEFINITION.exec(before)
  if (definition) return describe(before, definition[0].length, false)

  const open = before.lastIndexOf('](')
  if (open < 0 || isEscaped(before, open)) return undefined
  return describe(before, open + 2, isImage(before, open))
}

function describe(before: string, from: number, image: boolean): TypedDestination | undefined {
  const destination = before.slice(from)
  if (!PLAIN.test(destination)) return undefined
  const hash = destination.indexOf('#')
  if (hash < 0) return { from, image, path: destination }
  return {
    from,
    image,
    path: destination.slice(0, hash),
    fragment: { from: from + hash + 1, text: destination.slice(hash + 1) }
  }
}

/** Whether the "]" at `close` ends the text of an image: its "[" follows a "!". */
function isImage(before: string, close: number): boolean {
  let depth = 0
  for (let i = close; i >= 0; i--) {
    const char = before[i]
    if ((char !== '[' && char !== ']') || isEscaped(before, i)) continue
    depth += char === ']' ? 1 : -1
    if (depth === 0) return before[i - 1] === '!' && !isEscaped(before, i - 1)
  }
  // The link text starts on an earlier line: not known, and a link is likelier.
  return false
}

/** Whether the character at `index` follows an odd number of backslashes. */
function isEscaped(text: string, index: number): boolean {
  let slashes = 0
  for (let i = index - 1; i >= 0 && text[i] === '\\'; i--) slashes++
  return slashes % 2 === 1
}

/**
 * A relative path ("/" separators) as a link destination: each part
 * percent-encoded, parentheses too (they would end the destination), so
 * "My Notes/a (b).md" is "My%20Notes/a%20%28b%29.md".
 */
export function encodeLinkPath(path: string): string {
  return path
    .split('/')
    .map((part) => encodeURIComponent(part).replace(/\(/g, '%28').replace(/\)/g, '%29'))
    .join('/')
}

/** A destination's path as written, decoded; as typed when it is not valid encoding. */
export function decodeLinkPath(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}
