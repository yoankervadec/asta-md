import {
  EditorSelection,
  Prec,
  type EditorState,
  type Extension,
  type TransactionSpec
} from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { isVerbatimAt } from './markdownSyntax'

/** Brackets and quotes: they surround a selection anywhere, code included. */
const CODE_PAIRS: Readonly<Record<string, string>> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  "'": "'"
}

/** In Markdown text, the emphasis, code and math marks too (VS Code's Markdown pairs). */
const MARKDOWN_PAIRS: Readonly<Record<string, string>> = {
  ...CODE_PAIRS,
  '`': '`',
  '*': '*',
  _: '_',
  '~': '~',
  $: '$',
  '<': '>'
}

/**
 * Typing `*`, `_`, `~`, a backtick, `$`, a bracket or a quote with text selected
 * puts it on both sides of the selection, which stays selected: `*` again makes
 * it bold. In code and front matter only brackets and quotes do. With several
 * cursors every range is surrounded, or none when one of them selects nothing.
 * For Markdown documents only (EditorLanguage).
 *
 * @param enabled read at each key, so the setting applies without reconfiguring.
 */
export function autoSurround(enabled: () => boolean): Extension {
  // Before closeBrackets, which would surround with its own brackets only.
  return Prec.high(
    EditorView.inputHandler.of((view, from, to, text) => {
      if (!enabled()) return false
      const main = view.state.selection.main
      // Only plain typing over the selection (not, say, an autocorrection elsewhere).
      if (from !== main.from || to !== main.to) return false
      const spec = surroundSpec(view.state, text)
      if (!spec) return false
      view.dispatch(spec)
      return true
    })
  )
}

/** The change that surrounds each selected range with `text`'s pair, or null if none. */
export function surroundSpec(state: EditorState, text: string): TransactionSpec | null {
  const ranges = state.selection.ranges
  if (ranges.some((range) => range.empty)) return null
  const closings = ranges.map((range) => closingFor(state, text, range.from))
  if (closings.some((closing) => closing === undefined)) return null
  let index = 0
  return {
    ...state.changeByRange((range) => {
      const closing = closings[index++] as string
      const forward = range.head >= range.anchor
      return {
        changes: [
          { from: range.from, insert: text },
          { from: range.to, insert: closing }
        ],
        range: forward
          ? EditorSelection.range(range.from + 1, range.to + 1)
          : EditorSelection.range(range.to + 1, range.from + 1)
      }
    }),
    scrollIntoView: true,
    userEvent: 'input.type'
  }
}

function closingFor(state: EditorState, text: string, pos: number): string | undefined {
  const pairs = isVerbatimAt(state, pos) ? CODE_PAIRS : MARKDOWN_PAIRS
  return Object.hasOwn(pairs, text) ? pairs[text] : undefined
}
