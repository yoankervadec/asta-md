import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { Tree } from '@lezer/common'

/*
 * Helpers for the commands that edit Markdown structures (tables, lists): they find
 * the structure around the cursor in the editor's syntax tree.
 */

/** How long the parser may work to reach a position (it is usually already there). */
const PARSE_TIMEOUT_MS = 50

/** The syntax tree, parsed at least up to `pos` when that is quick enough. */
export function parsedTree(state: EditorState, pos: number): Tree {
  return ensureSyntaxTree(state, pos, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
}

/**
 * The cursor position (the head of the selection), if there is exactly one selection
 * range. The range may be a selection: Tab in a table leaves the next cell selected.
 */
export function singleCursor(state: EditorState): number | undefined {
  return state.selection.ranges.length === 1 ? state.selection.main.head : undefined
}
