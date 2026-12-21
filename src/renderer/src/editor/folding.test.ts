import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { codeFolding, foldedRanges } from '@codemirror/language'
import {
  EditorSelection,
  EditorState,
  type StateCommand,
  type Transaction
} from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { foldEnclosing, foldHeadingLevel } from './folding'

const DOC = [
  '# One',
  'a',
  '## One.A',
  'b',
  '### Deep',
  'c',
  '## One.B',
  'd',
  '',
  'Setext',
  '------',
  'e',
  '# Two',
  'f'
].join('\n')

function create(doc: string, cursorText: string): EditorState {
  return EditorState.create({
    doc,
    selection: EditorSelection.cursor(doc.lastIndexOf(cursorText)),
    extensions: [markdown({ base: markdownLanguage }), codeFolding()]
  })
}

/** Runs a command on `state`; the state after it, and whether it acted. */
function apply(command: StateCommand, state: EditorState): [EditorState, boolean] {
  let next = state
  const acted = command({
    state,
    dispatch: (transaction: Transaction) => (next = transaction.state)
  })
  return [next, acted]
}

/** The state after "Fold Level n" with the cursor at `cursorText`. */
function run(level: number, cursorText: string, doc = DOC): EditorState {
  return apply(foldHeadingLevel(level), create(doc, cursorText))[0]
}

/** The first line of each folded range. */
function foldedLines(state: EditorState): string[] {
  const lines: string[] = []
  foldedRanges(state).between(0, state.doc.length, (from) => {
    lines.push(state.doc.lineAt(from).text)
  })
  return lines
}

/** The cursor's line, the cursor shown as "|". */
function cursorLine(state: EditorState): string {
  const head = state.selection.main.head
  const line = state.doc.lineAt(head)
  return `${line.text.slice(0, head - line.from)}|${line.text.slice(head - line.from)}`
}

/** The cursor's line after "Fold Level n", the cursor shown as "|". */
function cursorAfter(level: number, cursorText: string): string {
  return cursorLine(run(level, cursorText))
}

/** The first line of each folded section, after "Fold Level n" with the cursor at `cursorText`. */
function foldLevel(level: number, cursorText = 'f', doc = DOC): string[] {
  return foldedLines(run(level, cursorText, doc))
}

describe('foldHeadingLevel', () => {
  it('folds every section of that level, ATX and setext', () => {
    expect(foldLevel(2)).toEqual(['## One.A', '## One.B', 'Setext'])
    expect(foldLevel(3)).toEqual(['### Deep'])
  })

  it("folds the cursor's section too, moving the cursor to its heading", () => {
    expect(foldLevel(1)).toEqual(['# One', '# Two'])
    expect(foldLevel(2, 'c')).toEqual(['## One.A', '## One.B', 'Setext'])
    expect(cursorAfter(1, 'f')).toBe('# Two|')
    expect(cursorAfter(2, 'c')).toBe('## One.A|')
  })

  it('leaves a cursor on a heading line where it is', () => {
    expect(cursorAfter(1, 'Two')).toBe('# |Two')
  })

  it('does nothing when no heading has that level', () => {
    expect(foldLevel(4)).toEqual([])
  })
})

describe('foldEnclosing', () => {
  it('folds the section the cursor is in, from anywhere in its text', () => {
    const [state, acted] = apply(foldEnclosing, create(DOC, 'b'))
    expect(acted).toBe(true)
    expect(foldedLines(state)).toEqual(['## One.A'])
    expect(cursorLine(state)).toBe('## One.A|')
  })

  it("folds the heading's own section with the cursor on the heading", () => {
    const [state] = apply(foldEnclosing, create(DOC, 'Deep'))
    expect(foldedLines(state)).toEqual(['### Deep'])
    expect(cursorLine(state)).toBe('### |Deep')
  })

  it('folds the innermost block first: a code block inside a section', () => {
    const doc = ['# Title', 'intro', '', '```js', 'let a', 'let b', '```', '', 'after'].join('\n')
    const [state] = apply(foldEnclosing, create(doc, 'let b'))
    expect(foldedLines(state)).toEqual(['```js'])
  })

  it('folds the next region out when the inner one is folded already', () => {
    const [once] = apply(foldEnclosing, create(DOC, 'c'))
    expect(foldedLines(once)).toEqual(['### Deep'])
    const [twice] = apply(foldEnclosing, once)
    expect(foldedLines(twice)).toEqual(['## One.A', '### Deep'])
    expect(cursorLine(twice)).toBe('## One.A|')
  })

  it('does nothing above the first heading, outside any block', () => {
    const [, acted] = apply(foldEnclosing, create('plain text\n\n# Later\nx', 'plain'))
    expect(acted).toBe(false)
  })
})
