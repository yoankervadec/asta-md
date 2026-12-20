import { indentMore } from '@codemirror/commands'
import { getIndentUnit } from '@codemirror/language'
import { openSearchPanel, selectNextOccurrence, selectSelectionMatches } from '@codemirror/search'
import { countColumn, EditorSelection, type StateCommand } from '@codemirror/state'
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
 * Tab: on a selection spanning several lines, indent those lines. Otherwise insert
 * spaces up to the next tab stop at each cursor (replacing any selected text).
 */
export const indentOrInsertTab: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  const spansLines = state.selection.ranges.some(
    (r) => state.doc.lineAt(r.from).number !== state.doc.lineAt(r.to).number
  )
  if (spansLines) return indentMore({ state, dispatch })

  const unit = getIndentUnit(state)
  const transaction = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.from)
    const column = countColumn(line.text.slice(0, range.from - line.from), state.tabSize)
    const spaces = ' '.repeat(unit - (column % unit))
    return {
      changes: { from: range.from, to: range.to, insert: spaces },
      range: EditorSelection.cursor(range.from + spaces.length)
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
