import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { EditorSelection, type EditorState, type Line } from '@codemirror/state'
import type { Command, EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { TableEditor, type TableEdit } from '@shared/markdown/table/TableEditor'

/**
 * CodeMirror commands for editing tables. The table logic itself lives in the
 * shared TableEditor (plain strings, unit-tested); this file only finds the table
 * around the cursor and applies the result.
 *
 * Each command returns false when the cursor is not in a table, so the key that
 * triggered it falls through to its usual meaning (indent, newline...).
 */

/** Tab: next cell, adding a row past the last one. */
export const tableNextCell: Command = (view) => editTable(view, (table) => table.nextCell())

/** Shift+Tab: previous cell. */
export const tablePreviousCell: Command = (view) => editTable(view, (table) => table.previousCell())

/**
 * Enter: new row below (or leave the table from an empty last row). On a line
 * like "| Name | Age |" that is not a table yet, makes it one.
 */
export const tableNewRow: Command = (view) =>
  editTable(view, (table) => table.newRow()) || createTable(view)

/** How long the parser may work to reach the cursor (it is usually already there). */
const PARSE_TIMEOUT_MS = 50

function editTable(view: EditorView, action: (table: TableEditor) => TableEdit): boolean {
  const cursor = singleCursor(view.state)
  if (cursor === undefined) return false
  const table = tableAt(view.state, cursor)
  if (!table) return false

  const line = view.state.doc.lineAt(cursor)
  const editor = TableEditor.at(table.lines, {
    line: line.number - table.first.number,
    column: cursor - line.from
  })
  if (!editor) return false
  replaceLines(view, table.first, table.last, action(editor))
  return true
}

function createTable(view: EditorView): boolean {
  const cursor = singleCursor(view.state)
  if (cursor === undefined) return false
  const line = view.state.doc.lineAt(cursor)
  if (!startsParagraph(view.state, line)) return false
  const edit = TableEditor.createFromHeader(line.text)
  if (!edit) return false
  replaceLines(view, line, line, edit)
  return true
}

/** The cursor position, if there is exactly one selection range. */
function singleCursor(state: EditorState): number | undefined {
  return state.selection.ranges.length === 1 ? state.selection.main.head : undefined
}

interface TableLines {
  readonly first: Line
  readonly last: Line
  readonly lines: string[]
}

/** The table containing `pos`, by lines. Tables in blockquotes are left alone. */
function tableAt(state: EditorState, pos: number): TableLines | undefined {
  const line = state.doc.lineAt(pos)
  const tree = ensureSyntaxTree(state, line.to, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
  let range: { from: number; to: number } | undefined
  tree.iterate({
    from: line.from,
    to: line.to,
    enter: (node) => {
      if (range || node.name === 'Blockquote') return false
      if (node.name !== 'Table') return true
      range = { from: node.from, to: node.to }
      return false
    }
  })
  if (!range) return undefined

  const first = state.doc.lineAt(range.from)
  const last = state.doc.lineAt(range.to)
  if (line.number < first.number || line.number > last.number) return undefined
  const lines: string[] = []
  for (let number = first.number; number <= last.number; number++) {
    lines.push(state.doc.line(number).text)
  }
  return { first, last, lines }
}

/** Whether a line is the first line of a paragraph (so not code, a quote, a heading...). */
function startsParagraph(state: EditorState, line: Line): boolean {
  const start = line.from + (line.text.length - line.text.trimStart().length)
  const tree = ensureSyntaxTree(state, line.to, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
  for (let node: SyntaxNode | null = tree.resolveInner(start, 1); node; node = node.parent) {
    if (node.name === 'Paragraph') {
      const container = node.parent?.name
      return node.from === start && (container === 'Document' || container === 'ListItem')
    }
  }
  return false
}

/** Replaces lines first..last with the edit's lines and places the selection. */
function replaceLines(view: EditorView, first: Line, last: Line, edit: TableEdit): void {
  let lineStart = first.from
  for (let index = 0; index < edit.selection.line; index++) {
    lineStart += edit.lines[index].length + 1
  }
  view.dispatch({
    changes: { from: first.from, to: last.to, insert: edit.lines.join('\n') },
    // Selection positions refer to the document after the change.
    selection: EditorSelection.single(
      lineStart + edit.selection.from,
      lineStart + edit.selection.to
    ),
    scrollIntoView: true,
    userEvent: 'input.table'
  })
}
