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

/** The sections to fold: every heading of that level not folded already. */
function headingFolds(state: EditorState, level: number): FoldRange[] {
  const folded = foldedRanges(state)
  const ranges: FoldRange[] = []
  for (const heading of documentHeadings(state)) {
    if (heading.level !== level) continue
    const line = state.doc.lineAt(heading.from)
    const range = foldable(state, line.from, line.to)
    if (!range) continue
    let already = false
    folded.between(range.from, range.to, (from, to) => {
      if (from === range.from && to === range.to) already = true
    })
    if (!already) ranges.push(range)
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
