import { deleteBracketPair, insertBracket } from '@codemirror/autocomplete'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { autoCloseBrackets } from './brackets'
import { frontMatterSyntax } from './frontMatter'

/** `|` marks the cursor. Same Markdown setup as the editor (baseExtensions). */
function stateOf(marked: string): EditorState {
  const cursor = marked.indexOf('|')
  return EditorState.create({
    doc: marked.replace('|', ''),
    selection: EditorSelection.cursor(cursor),
    extensions: [
      markdown({ base: markdownLanguage, extensions: frontMatterSyntax }),
      autoCloseBrackets()
    ]
  })
}

function markedOf(state: EditorState): string {
  const head = state.selection.main.head
  const doc = state.doc.toString()
  return doc.slice(0, head) + '|' + doc.slice(head)
}

/** Types each character in turn, as the editor's input handler would. */
function type(marked: string, text: string): string {
  let state = stateOf(marked)
  for (const char of text) {
    const tr =
      insertBracket(state, char) ??
      state.update({
        changes: { from: state.selection.main.head, insert: char },
        selection: EditorSelection.cursor(state.selection.main.head + 1)
      })
    state = tr.state
  }
  return markedOf(state)
}

function backspace(marked: string): string | false {
  let state = stateOf(marked)
  const done = deleteBracketPair({ state, dispatch: (tr) => (state = tr.state) })
  return done && markedOf(state)
}

describe('autoCloseBrackets', () => {
  it('closes brackets and backticks', () => {
    expect(type('see |', '(')).toBe('see (|)')
    expect(type('|', '[')).toBe('[|]')
    expect(type('|', '{')).toBe('{|}')
    expect(type('a |', '`')).toBe('a `|`')
  })

  it('steps over the closing bracket it added', () => {
    expect(type('|', '(a)')).toBe('(a)|')
    expect(type('|', '[x](y)')).toBe('[x](y)|')
    expect(type('a |', '`b`')).toBe('a `b`|')
  })

  it('does not close quotes, which are apostrophes in prose', () => {
    expect(type('it|', "'")).toBe("it'|")
    expect(type('say |', '"')).toBe('say "|')
  })

  it('does not close a bracket typed right before a word', () => {
    expect(type('|word', '(')).toBe('(|word')
  })

  it('Backspace in an empty pair deletes both', () => {
    expect(backspace('a (|)')).toBe('a |')
    expect(backspace('a (|b)')).toBe(false)
  })

  it('leaves a typed code fence alone', () => {
    expect(type('|', '```')).toBe('```|')
  })
})
