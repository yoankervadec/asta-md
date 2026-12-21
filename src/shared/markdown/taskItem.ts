/*
 * Task list items, as GitHub writes them: a list item whose text starts with
 * a box, "[ ]" (to do) or "[x]" (done), followed by a space or the end of
 * the line.
 *
 *   - [ ] write the plan
 *   > 1. [x] inside a quote too
 */

/** Quote marks, the list marker, then the box. Group 1 ends just before the box's mark. */
const TASK_LINE = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([ xX])\](?=[ \t]|$)/

/** A box's state in a task item's text: "[x] done" is true, "[ ] to do" false; else undefined. */
export function taskBoxState(text: string): boolean | undefined {
  const match = /^\[([ xX])\](?=[ \t]|$)/.exec(text)
  return match ? match[1] !== ' ' : undefined
}

/**
 * The change that sets the box of the task item on this line to `done`:
 * where its mark is in the line, and the mark to write. Undefined when the
 * line is not a task item, or its box already says so.
 */
export function setTaskBox(
  line: string,
  done: boolean
): { readonly column: number; readonly insert: string } | undefined {
  const match = TASK_LINE.exec(line)
  if (!match || (match[2] !== ' ') === done) return undefined
  return { column: match[1].length, insert: done ? 'x' : ' ' }
}
