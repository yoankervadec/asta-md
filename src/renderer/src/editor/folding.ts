import { codeFolding, foldable, foldEffect, foldedRanges, foldGutter } from '@codemirror/language'
import {
  EditorSelection,
  type EditorState,
  type Extension,
  type StateCommand
} from '@codemirror/state'
import { documentHeadings } from './outline'

/*
 * Folding. What can fold comes from the Markdown language: a heading folds its
 * whole section (up to the next heading of the same or higher level), and multi-line
 * blocks (code, quotes, lists) fold too.
 */

const CHEVRON =
  '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">' +
  '<path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" ' +
  'stroke-linecap="round" stroke-linejoin="round"/></svg>'

function marker(open: boolean): HTMLElement {
  const element = document.createElement('span')
  element.className = `cm-fold-marker ${open ? 'cm-fold-marker--open' : 'cm-fold-marker--folded'}`
  element.title = open ? 'Fold' : 'Unfold'
  element.innerHTML = CHEVRON
  return element
}

/**
 * @param showChevrons false keeps folding (commands, shortcuts) but hides the gutter.
 */
export function folding(showChevrons: boolean): Extension {
  return [
    codeFolding({ placeholderText: '…' }),
    showChevrons ? foldGutter({ markerDOM: marker }) : []
  ]
}

/** A folded range: from the end of its first line to the end of what it hides. */
interface FoldRange {
  readonly from: number
  readonly to: number
}

/**
 * "Fold Level n": folds the section of every heading of level `n` ("##" for 2).
 * Deeper sections are hidden inside the folded ones; shallower ones stay open.
 * A cursor the folds would hide moves up to the end of its section's heading,
 * as when folding by hand. Levels are the headings' own, not their nesting: a
 * document that starts at "##" has nothing at level 1.
 */
export function foldHeadingLevel(level: number): StateCommand {
  return ({ state, dispatch }) => {
    const ranges = headingFolds(state, level)
    if (ranges.length === 0) return false
    dispatch(
      state.update({
        effects: ranges.map((range) => foldEffect.of(range)),
        selection: outsideFolds(state.selection, ranges),
        scrollIntoView: true
      })
    )
    return true
  }
}

/**
 * "Fold", as in VS Code: folds the innermost region holding each cursor (the
 * section it is in, or a code block or quote inside it), not only one
 * starting on the cursor's line as CodeMirror's `foldCode` does. A region folded
 * already is skipped, so folding again folds the next one out. A cursor the fold
 * hides moves to the end of the fold's first line.
 */
export const foldEnclosing: StateCommand = ({ state, dispatch }) => {
  const ranges: FoldRange[] = []
  for (const range of state.selection.ranges) {
    const fold = enclosingFold(state, range.head)
    if (fold && !ranges.some((r) => r.from === fold.from && r.to === fold.to)) ranges.push(fold)
  }
  if (ranges.length === 0) return false
  dispatch(
    state.update({
      effects: ranges.map((range) => foldEffect.of(range)),
      selection: outsideFolds(state.selection, ranges),
      scrollIntoView: true
    })
  )
  return true
}

/**
 * The innermost foldable range, not folded yet, that starts on the line of `pos`
 * or on a line above it and reaches that line. Ranges start at the end of their
 * first line, so walking up from `pos` meets the innermost first.
 */
function enclosingFold(state: EditorState, pos: number): FoldRange | undefined {
  const target = state.doc.lineAt(pos)
  for (let number = target.number; number >= 1; number--) {
    const line = state.doc.line(number)
    const range = foldable(state, line.from, line.to)
    if (range && range.to >= target.from && !isFolded(state, range)) return range
  }
  return undefined
}

function isFolded(state: EditorState, range: FoldRange): boolean {
  let folded = false
  foldedRanges(state).between(range.from, range.to, (from, to) => {
    if (from === range.from && to === range.to) folded = true
  })
  return folded
}

/** The sections to fold: every heading of that level not folded already. */
function headingFolds(state: EditorState, level: number): FoldRange[] {
  const ranges: FoldRange[] = []
  for (const heading of documentHeadings(state)) {
    if (heading.level !== level) continue
    const line = state.doc.lineAt(heading.from)
    const range = foldable(state, line.from, line.to)
    if (range && !isFolded(state, range)) ranges.push(range)
  }
  return ranges
}

/**
 * The selection with every range that reaches into a fold collapsed to a cursor
 * at the fold's start (its heading's end). Folds of one level never overlap.
 */
function outsideFolds(selection: EditorSelection, folds: readonly FoldRange[]): EditorSelection {
  const hidden = (pos: number): FoldRange | undefined =>
    folds.find((fold) => pos > fold.from && pos <= fold.to)
  return EditorSelection.create(
    selection.ranges.map((range) => {
      const fold = hidden(range.head) ?? hidden(range.anchor)
      return fold ? EditorSelection.cursor(fold.from) : range
    }),
    selection.mainIndex
  )
}
