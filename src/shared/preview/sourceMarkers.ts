import type { LineRange } from '../components/MappedText'

/*
 * How the preview's HTML says which document lines each block shows: HTML
 * comments around the block.
 *
 *   <!--asta-lines 4-6--><p>Two lines of text,
 *   in one paragraph.</p>
 *   <!--/asta-lines-->
 *
 * Lines are 0-based, the second number excluded. Comments rather than attributes
 * because they can surround what has no single element to carry an attribute
 * (raw HTML, a component's output), and because they change nothing for CSS:
 * `:first-child` and `h1 + p` ignore them, so the user's preview.css still
 * matches. Pairs nest like the blocks they surround (a list, then its items).
 */

const OPENING = /^asta-lines (\d+)-(\d+)$/
const CLOSING = '/asta-lines'

export function openingMarker(lines: LineRange): string {
  return `<!--asta-lines ${lines.from}-${lines.to}-->`
}

export const CLOSING_MARKER = `<!--${CLOSING}-->`

/** The lines named by a comment's text (`Comment.data`), when it opens a block. */
export function readOpeningMarker(comment: string): LineRange | undefined {
  const match = OPENING.exec(comment)
  return match ? { from: Number(match[1]), to: Number(match[2]) } : undefined
}

export function isClosingMarker(comment: string): boolean {
  return comment === CLOSING
}
