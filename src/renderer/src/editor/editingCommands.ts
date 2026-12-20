import { indentMore, toggleComment } from '@codemirror/commands'
import { getIndentUnit, indentUnit } from '@codemirror/language'
import { openSearchPanel, selectNextOccurrence, selectSelectionMatches } from '@codemirror/search'
import {
  countColumn,
  EditorSelection,
  Transaction,
  type SelectionRange,
  type StateCommand
} from '@codemirror/state'
import type { Command } from '@codemirror/view'

/*
 * VS Code behaviours that CodeMirror does not provide out of the box.
 * StateCommands only need the state, so they are unit-tested without a browser.
 */

/** ⇧⌘↩: new line above the cursor, with the current line's indentation. */
export const insertLineAbove: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  const transaction = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.head)
    const indent = /^[ \t]*/.exec(line.text)?.[0] ?? ''
    return {
      changes: { from: line.from, insert: indent + state.lineBreak },
      range: EditorSelection.cursor(line.from + indent.length)
    }
  })
  dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input' }))
  return true
}

/**
 * ⌘L: select the current line; pressed again, extend to the next line.
 * A selection always ends at the start of the following line, as in VS Code, so the
 * next press naturally takes the line the selection ends on.
 */
export const expandLineSelection: StateCommand = ({ state, dispatch }) => {
  const { doc } = state
  const ranges = state.selection.ranges.map((range) => {
    const from = doc.lineAt(range.from).from
    const to = Math.min(doc.lineAt(range.to).to + 1, doc.length)
    return EditorSelection.range(from, to)
  })
  dispatch(
    state.update({
      selection: EditorSelection.create(ranges, state.selection.mainIndex),
      scrollIntoView: true,
      userEvent: 'select'
    })
  )
  return true
}

/**
 * Tab: on a selection spanning several lines, indent those lines. Otherwise, at each
 * cursor (replacing any selected text), insert a tab character, or spaces up to the
 * next tab stop when the indent unit is spaces (setting editor.insertSpaces).
 */
export const indentOrInsertTab: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  const spansLines = state.selection.ranges.some(
    (r) => state.doc.lineAt(r.from).number !== state.doc.lineAt(r.to).number
  )
  if (spansLines) return indentMore({ state, dispatch })

  const useTabs = state.facet(indentUnit).includes('\t')
  const unit = getIndentUnit(state)
  const transaction = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.from)
    const column = countColumn(line.text.slice(0, range.from - line.from), state.tabSize)
    const insert = useTabs ? '\t' : ' '.repeat(unit - (column % unit))
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.cursor(range.from + insert.length)
    }
  })
  dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input' }))
  return true
}

/** ⇧⌘L: a cursor on every occurrence of the selection, or of the word at the cursor. */
export const selectAllOccurrences: Command = (view) => {
  if (view.state.selection.ranges.some((r) => r.empty)) selectNextOccurrence(view)
  return selectSelectionMatches(view)
}

/** ⌥⌘↑ / ⌥⌘↓: add a cursor on the line above / below each cursor. */
export function addCursorVertically(forward: boolean): Command {
  return (view) => {
    const { ranges } = view.state.selection
    const added = ranges
      .map((range) => view.moveVertically(EditorSelection.cursor(range.head), forward))
      .filter((moved, i) => moved.head !== ranges[i].head)
    if (added.length === 0) return false
    const all = [...ranges, ...added]
    view.dispatch({
      // The newest cursor becomes the main one, so repeated presses keep going.
      selection: EditorSelection.create(all, all.length - 1),
      scrollIntoView: true,
      userEvent: 'select'
    })
    return true
  }
}

/** ⌥⌘F: the find bar, with the replace field focused. */
export const openReplacePanel: Command = (view) => {
  openSearchPanel(view)
  view.dom.querySelector<HTMLInputElement>('.cm-search [name=replace]')?.focus()
  return true
}

/**
 * ⌘/: toggle comment, with the cursor inside the comment as in VS Code. CodeMirror
 * leaves a cursor that was at the start of the line (always the case on an empty
 * line) in front of the inserted "<!-- "; this moves it just after.
 */
export const toggleCommentInside: StateCommand = ({ state, dispatch }) =>
  toggleComment({
    state,
    dispatch: (transaction) => {
      // Where an opening token ("<!-- ") was inserted, in the new document.
      const openers: { line: number; end: number }[] = []
      transaction.changes.iterChanges((_fromA, _toA, fromB, toB, inserted) => {
        // "<!-- " alone, or "<!--  -->" in one piece on an empty line. A closing
        // token (" -->") starts with a space, so it never matches.
        const opener = /^\S+ /.exec(inserted.toString())?.[0]
        if (opener && fromB + opener.length <= toB) {
          openers.push({ line: transaction.newDoc.lineAt(fromB).from, end: fromB + opener.length })
        }
      })
      const inside = (pos: number): number => {
        const opener = openers.find((o) => pos >= o.line && pos < o.end)
        return opener ? opener.end : pos
      }
      const move = (range: SelectionRange): SelectionRange =>
        EditorSelection.range(inside(range.anchor), inside(range.head))
      const selection = transaction.newSelection
      dispatch(
        state.update({
          changes: transaction.changes,
          selection: EditorSelection.create(selection.ranges.map(move), selection.mainIndex),
          scrollIntoView: true,
          userEvent: transaction.annotation(Transaction.userEvent)
        })
      )
    }
  })
