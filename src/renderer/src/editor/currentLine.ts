import { RangeSet, type EditorState, type Extension, type Range } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, gutterLineClass } from '@codemirror/view'

/*
 * Soft highlight of the line each cursor is on. Lines holding a selection are not
 * highlighted (the selection already shows where you are). The colour, and the
 * "only while focused" rule, live in theme.ts.
 *
 * Own class names (`cm-currentLine`, not CodeMirror's `cm-activeLine`), so
 * CodeMirror's default blue for the latter never shows through.
 */

const lineDecoration = Decoration.line({ class: 'cm-currentLine' })

const gutterMarker = new (class extends GutterMarker {
  override elementClass = 'cm-currentLineGutter'
})()

/** Start of each line that holds an empty cursor, sorted, without duplicates. */
function cursorLineStarts(state: EditorState): number[] {
  const starts = new Set<number>()
  for (const range of state.selection.ranges) {
    if (range.empty) starts.add(state.doc.lineAt(range.head).from)
  }
  return [...starts].sort((a, b) => a - b)
}

export function currentLineHighlight(): Extension {
  return [
    EditorView.decorations.compute(['doc', 'selection'], (state) =>
      Decoration.set(cursorLineStarts(state).map((from) => lineDecoration.range(from)))
    ),
    // Also marks the gutter, so the highlight runs the full width and the fold
    // chevron of the current heading can stay visible.
    gutterLineClass.compute(['doc', 'selection'], (state) =>
      RangeSet.of(
        cursorLineStarts(state).map((from): Range<GutterMarker> => gutterMarker.range(from))
      )
    )
  ]
}
