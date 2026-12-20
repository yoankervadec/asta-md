import { indentUnit } from '@codemirror/language'
import {
  EditorSelection,
  Transaction,
  type EditorState,
  type StateCommand
} from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { ListEditor, type ListEdit } from '@shared/markdown/list/ListEditor'
import { parsedTree, singleCursor } from './markdownSyntax'

/**
 * CodeMirror commands for nesting list items. The list logic lives in the shared
 * ListEditor (plain strings, unit-tested); this file only finds the list around the
 * cursor and applies the result.
 *
 * Each command returns false unless the cursor is at the start of a list item (in
 * its marker or right after it), so Tab and Shift+Tab keep their usual meaning
 * elsewhere. At the start of an item that cannot move (the first of its list, a
 * top-level item), the key is taken and nothing happens: a tab typed there would
 * only break the item.
 */

/** Tab: nest the item (and its children) under the item above. */
export const listIndent: StateCommand = (target) => editList(target, (list) => list.indent())

/** Shift+Tab: move the item (and its children) back to its parent's level. */
export const listOutdent: StateCommand = (target) => editList(target, (list) => list.outdent())

type StateTarget = Parameters<StateCommand>[0]

function editList(
  { state, dispatch }: StateTarget,
  action: (list: ListEditor) => ListEdit | undefined
): boolean {
  if (state.readOnly) return false
  const cursor = singleCursor(state)
  if (cursor === undefined || !state.selection.main.empty) return false
  const list = listAt(state, cursor)
  if (!list) return false

  const line = state.doc.lineAt(cursor)
  const editor = ListEditor.at(
    list.lines,
    { line: line.number - list.firstLine, column: cursor - line.from },
    { useTabs: state.facet(indentUnit).includes('\t') }
  )
  if (!editor) return false
  const edit = action(editor)
  if (edit) dispatch(apply(state, list.firstLine, edit))
  return true
}

interface ListLines {
  /** The list's first line number (1-based, as in the document). */
  readonly firstLine: number
  readonly lines: string[]
}

/**
 * The outermost list containing the cursor's line, by lines: an item's parent and
 * siblings are all in it. Lists in blockquotes are left alone.
 */
function listAt(state: EditorState, pos: number): ListLines | undefined {
  const line = state.doc.lineAt(pos)
  const start = line.from + (line.text.length - line.text.trimStart().length)
  let list: { from: number; to: number } | undefined
  for (
    let node: SyntaxNode | null = parsedTree(state, line.to).resolveInner(start, 1);
    node;
    node = node.parent
  ) {
    if (node.name === 'Blockquote') return undefined
    if (node.name === 'BulletList' || node.name === 'OrderedList') list = node
  }
  if (!list) return undefined

  const first = state.doc.lineAt(list.from).number
  const last = state.doc.lineAt(list.to).number
  const lines: string[] = []
  for (let number = first; number <= last; number++) lines.push(state.doc.line(number).text)
  return { firstLine: first, lines }
}

function apply(state: EditorState, firstLine: number, edit: ListEdit): Transaction {
  const { doc } = state
  const from = doc.line(firstLine + edit.start).from
  const to = doc.line(firstLine + edit.end).to
  return state.update({
    changes: { from, to, insert: edit.lines.join('\n') },
    // The cursor is on the first line, which starts where the replaced text did.
    selection: EditorSelection.cursor(from + edit.cursor),
    scrollIntoView: true,
    userEvent: 'input.list'
  })
}
