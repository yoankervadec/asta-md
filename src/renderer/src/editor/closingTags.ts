import { EditorSelection, type EditorState, type Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { openingTagBefore } from '@shared/components/ComponentDocument'
import { isVerbatimAt } from './markdownSyntax'

/** How far back to look for the start of the tag. */
const LOOK_BEHIND = 2000

/**
 * Typing `>` at the end of a component's opening tag adds its closing tag after
 * the cursor: `<Callout title="x"` then `>` gives `<Callout title="x">|</Callout>`.
 * A self-closing tag (`/>`) gets none, nor does HTML (lower case), nor a tag in
 * code or front matter. Nothing either when the closing tag is already there,
 * right after the cursor. For Markdown documents only (EditorLanguage).
 *
 * @param enabled read at each `>`, so the setting applies without reconfiguring.
 */
export function autoCloseComponentTags(enabled: () => boolean): Extension {
  return EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== '>' || !enabled()) return false
    const insert = closingTagInsert(view.state, from, to)
    if (insert === undefined) return false
    view.dispatch({
      changes: { from, to, insert },
      selection: EditorSelection.cursor(from + 1),
      scrollIntoView: true,
      userEvent: 'input.type'
    })
    return true
  })
}

/**
 * What typing `>` over from..to inserts with its closing tag (`></Name>`), or
 * undefined when `>` should go in alone. One cursor only: several cursors type
 * plainly.
 */
export function closingTagInsert(state: EditorState, from: number, to: number): string | undefined {
  if (state.selection.ranges.length !== 1 || isVerbatimAt(state, from)) return undefined
  const name = openingTagBefore(state.sliceDoc(Math.max(0, from - LOOK_BEHIND), from))
  if (!name) return undefined
  const closing = `</${name}>`
  if (state.sliceDoc(to, to + closing.length) === closing) return undefined
  return `>${closing}`
}
