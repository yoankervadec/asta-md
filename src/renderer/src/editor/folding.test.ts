import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { codeFolding, foldedRanges } from '@codemirror/language'
import { EditorSelection, EditorState, type Transaction } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { foldHeadingLevel } from './folding'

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

/** The state after "Fold Level n" with the cursor at `cursorText`. */
function run(level: number, cursorText: string, doc = DOC): EditorState {
  let state = EditorState.create({
    doc,
    selection: EditorSelection.cursor(doc.lastIndexOf(cursorText)),
    extensions: [markdown({ base: markdownLanguage }), codeFolding()]
  })
  foldHeadingLevel(level)({
    state,
    dispatch: (transaction: Transaction) => (state = transaction.state)
  })
  return state
}

/** The cursor's line after "Fold Level n", the cursor shown as "|". */
function cursorAfter(level: number, cursorText: string): string {
  const state = run(level, cursorText)
  const head = state.selection.main.head
  const line = state.doc.lineAt(head)
  return `${line.text.slice(0, head - line.from)}|${line.text.slice(head - line.from)}`
}

/** The first line of each folded section, after "Fold Level n" with the cursor at `cursorText`. */
function foldLevel(level: number, cursorText = 'f', doc = DOC): string[] {
  const state = run(level, cursorText, doc)
  const lines: string[] = []
  foldedRanges(state).between(0, state.doc.length, (from) => {
    lines.push(state.doc.lineAt(from).text)
  })
  return lines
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
