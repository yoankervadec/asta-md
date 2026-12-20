import { foldedRanges, unfoldEffect } from '@codemirror/language'
import {
  EditorSelection,
  type EditorState,
  type Text,
  type TransactionSpec
} from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { EditorController } from './EditorController'

/*
 * Taking the user to a place in the document: Go to Heading, a double-click in
 * the preview.
 */

/** Lines looked at around the picked one, nearest first. */
const NEARBY = [0, -1, 1, -2, 2]

/**
 * Where the cursor goes for a place picked in the preview: on `word` when it
 * is on `line` or a line near it (a wrapped paragraph is mapped to its lines in
 * proportion, so the line can be off), else at the start of `line`. `before`,
 * the text just before the word, picks the right one of several. `line` is
 * 0-based.
 */
export function positionOfLine(doc: Text, line: number, word?: string, before = ''): number {
  const index = Math.min(Math.max(line, 0), doc.lines - 1)
  if (word) {
    const searches = before ? [{ needle: before + word, skip: before.length }] : []
    searches.push({ needle: word, skip: 0 })
    for (const { needle, skip } of searches) {
      for (const offset of NEARBY) {
        const candidate = index + offset
        if (candidate < 0 || candidate >= doc.lines) continue
        const { from, text } = doc.line(candidate + 1)
        const column = text.indexOf(needle)
        if (column >= 0) return from + column + skip
      }
    }
  }
  return doc.line(index + 1).from
}

/**
 * Puts the cursor at `pos`, opening any fold that hides it. `top` scrolls it
 * near the top of the window; `nearest` scrolls only if it is out of view.
 */
export function revealPosition(
  editor: EditorController,
  pos: number,
  place: 'top' | 'nearest'
): void {
  const scroll = EditorView.scrollIntoView(pos, {
    y: place === 'top' ? 'start' : 'nearest',
    yMargin: 48
  })
  editor.applyAndScroll(selectAndUnfold(editor.state, pos), scroll)
}

/** The cursor at `pos`, with the folds that hide it opened. */
export function selectAndUnfold(state: EditorState, pos: number): TransactionSpec {
  const unfold: ReturnType<typeof unfoldEffect.of>[] = []
  foldedRanges(state).between(0, state.doc.length, (from, to) => {
    // A fold hides (from, to]: the line it starts on stays visible.
    if (from < pos && pos <= to) unfold.push(unfoldEffect.of({ from, to }))
  })
  return { selection: EditorSelection.cursor(pos), effects: unfold, userEvent: 'select' }
}
