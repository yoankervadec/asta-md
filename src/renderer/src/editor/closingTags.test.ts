import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { closingTagInsert } from './closingTags'

/** What `>` inserts at "|" in `doc`. */
function typeAt(doc: string, ranges = 1): string | undefined {
  const pos = doc.indexOf('|')
  const text = doc.replace('|', '')
  const state = EditorState.create({
    doc: text,
    selection: EditorSelection.create(
      Array.from({ length: ranges }, (_, i) => EditorSelection.cursor(pos + i)),
      0
    ),
    extensions: [EditorState.allowMultipleSelections.of(true), markdown({ base: markdownLanguage })]
  })
  ensureSyntaxTree(state, state.doc.length, 1000)
  return closingTagInsert(state, pos, pos)
}

describe('closingTagInsert', () => {
  it("closes a component's opening tag, known or not", () => {
    expect(typeAt('<ComponentThatDoesntExist|')).toBe('></ComponentThatDoesntExist>')
    expect(typeAt('Some text <Callout title="A note" type=tip|')).toBe('></Callout>')
  })

  it('leaves self-closing tags, HTML and prose alone', () => {
    expect(typeAt('<Callout /|')).toBeUndefined()
    expect(typeAt('<details|')).toBeUndefined()
    expect(typeAt('a -|')).toBeUndefined()
  })

  it('does not close twice', () => {
    expect(typeAt('<Callout|</Callout>')).toBeUndefined()
  })

  it('stays out of code', () => {
    expect(typeAt('```html\n<Callout|\n```')).toBeUndefined()
    expect(typeAt('Inline `<Callout|` code')).toBeUndefined()
  })

  it('types plainly with several cursors', () => {
    expect(typeAt('<Callout|  ', 2)).toBeUndefined()
  })
})
