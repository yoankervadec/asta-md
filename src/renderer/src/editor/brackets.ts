import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { markdownLanguage } from '@codemirror/lang-markdown'
import { Prec, type Extension } from '@codemirror/state'
import { keymap } from '@codemirror/view'

/**
 * Pairs closed automatically in Markdown text. Quotes are left out on purpose: in
 * prose they fight with apostrophes ("it's"). Fenced code keeps its own language's
 * pairs (quotes included), since CodeMirror reads them from the language at the cursor.
 */
export const MARKDOWN_CLOSING_BRACKETS = ['(', '[', '{', '`']

/**
 * Typing an opening bracket adds the closing one; typing the closing one over it
 * steps past; Backspace between an empty pair deletes both.
 */
export function autoCloseBrackets(): Extension {
  return [
    closeBrackets(),
    // The data facet is shared by every configuration of the Markdown language,
    // including ours (markdown({ base: markdownLanguage, extensions })).
    markdownLanguage.data.of({ closeBrackets: { brackets: MARKDOWN_CLOSING_BRACKETS } }),
    // Plain Backspace is CodeMirror's (defaultKeymap), not a command: same here.
    Prec.high(keymap.of(closeBracketsKeymap))
  ]
}
