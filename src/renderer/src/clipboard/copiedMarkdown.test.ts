import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { frontMatterSyntax } from '../editor/frontMatter'
import { copiedMarkdown } from './copiedMarkdown'

/** A state whose selection is marked in `doc` by `[` and `]`, or a cursor by `^`. */
function state(doc: string): EditorState {
  const cursor = doc.indexOf('^')
  const text = doc.replace(/[[\]^]/g, '')
  const selection =
    cursor >= 0
      ? EditorSelection.cursor(cursor)
      : EditorSelection.range(doc.indexOf('['), doc.indexOf(']') - 1)
  return EditorState.create({
    doc: text,
    selection,
    extensions: markdown({ base: markdownLanguage, extensions: frontMatterSyntax })
  })
}

const copy = (doc: string): ReturnType<typeof copiedMarkdown> => copiedMarkdown(state(doc))

describe('copiedMarkdown', () => {
  it('copies part of a line as inline Markdown', () => {
    expect(copy('Some [**bold**] words')).toEqual({
      text: '**bold**',
      markdown: '**bold**',
      inline: true
    })
    expect(copy('# A [Title]')!.inline).toBe(true)
    expect(copy('- [an item]')!.inline).toBe(true)
  })

  it('copies whole lines as blocks', () => {
    expect(copy('[# A Title]\n\ntext')).toEqual({
      text: '# A Title',
      markdown: '# A Title',
      inline: false
    })
    expect(copy('[one\ntw]o')!.inline).toBe(false)
  })

  it('copies the line of a cursor, as the editor does', () => {
    expect(copy('one\nt^wo\nthree')).toEqual({ text: 'two', markdown: 'two', inline: false })
  })

  it('stays plain inside a code block, and renders all of one', () => {
    expect(copy('```js\nlet [a] = 1\n```')).toBeNull()
    expect(copy('```js\n[let a = 1]\n```')).toBeNull()
    expect(copy('[```js\nlet a = 1\n```]')!.markdown).toBe('```js\nlet a = 1\n```')
  })

  it('widens a copy that cuts a code block or a table to all of it', () => {
    const code = 'Text [here\n\n```\ncode\n]more\n```'
    expect(copy(code)!.markdown).toBe('here\n\n```\ncode\nmore\n```')
    const table = '| a | b |\n| - | - |\n| [1 | 2 |\n\nafter]'
    expect(copy(table)!.markdown).toBe('| a | b |\n| - | - |\n| 1 | 2 |\n\nafter')
  })

  it('leaves the front matter out', () => {
    expect(copy('---\nti[tle: x\n---\n\nText]')!.markdown).toBe('\n\nText')
    expect(copy('---\n[title: x]\n---\n\nText')).toBeNull()
  })

  it('joins several selections as blocks', () => {
    const s = EditorState.create({
      doc: 'one two',
      selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(4, 7)]),
      extensions: [
        EditorState.allowMultipleSelections.of(true),
        markdown({ base: markdownLanguage })
      ]
    })
    expect(copiedMarkdown(s)).toEqual({ text: 'one\ntwo', markdown: 'one\n\ntwo', inline: false })
  })
})
