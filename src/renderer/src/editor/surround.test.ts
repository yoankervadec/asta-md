import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { frontMatterSyntax } from './frontMatter'
import { surroundSpec } from './surround'

/** `«` marks a selection's anchor and `»` its head (`»word«` is backward), `|` a cursor. */
function stateOf(marked: string): EditorState {
  const ranges: ReturnType<typeof EditorSelection.range>[] = []
  let doc = ''
  let start: { pos: number; marker: string } | undefined
  for (const char of marked) {
    if (char === '|') ranges.push(EditorSelection.cursor(doc.length))
    else if ((char === '«' || char === '»') && !start) start = { pos: doc.length, marker: char }
    else if (char === '«' || char === '»') {
      const forward = start!.marker === '«'
      ranges.push(
        forward
          ? EditorSelection.range(start!.pos, doc.length)
          : EditorSelection.range(doc.length, start!.pos)
      )
      start = undefined
    } else doc += char
  }
  const state = EditorState.create({
    doc,
    selection: EditorSelection.create(ranges),
    extensions: [
      EditorState.allowMultipleSelections.of(true),
      markdown({ base: markdownLanguage, extensions: frontMatterSyntax })
    ]
  })
  ensureSyntaxTree(state, state.doc.length, 1000)
  return state
}

/** The document with each selection marked «anchor..head», or false when nothing surrounds. */
function type(marked: string, text: string): string | false {
  const state = stateOf(marked)
  const spec = surroundSpec(state, text)
  if (!spec) return false
  const next = state.update(spec).state
  let doc = next.doc.toString()
  const ranges = [...next.selection.ranges].sort((a, b) => b.from - a.from)
  for (const range of ranges) {
    doc =
      doc.slice(0, range.from) +
      (range.anchor <= range.head ? '«' : '»') +
      doc.slice(range.from, range.to) +
      (range.anchor <= range.head ? '»' : '«') +
      doc.slice(range.to)
  }
  return doc
}

describe('surroundSpec', () => {
  it('surrounds the selection with Markdown marks, keeping it selected', () => {
    expect(type('a «word» b', '*')).toBe('a *«word»* b')
    expect(type('a «word» b', '_')).toBe('a _«word»_ b')
    expect(type('a «word» b', '~')).toBe('a ~«word»~ b')
    expect(type('a «word» b', '`')).toBe('a `«word»` b')
    expect(type('a «x^2» b', '$')).toBe('a $«x^2»$ b')
    expect(type('a «url» b', '<')).toBe('a <«url»> b')
  })

  it('surrounds with brackets and quotes', () => {
    expect(type('«word»', '(')).toBe('(«word»)')
    expect(type('«word»', '[')).toBe('[«word»]')
    expect(type('«word»', '"')).toBe('"«word»"')
  })

  it('twice makes bold', () => {
    const once = type('«word»', '*') as string
    expect(type(once, '*')).toBe('**«word»**')
  })

  it('keeps a backward selection backward', () => {
    expect(type('a »word« b', '*')).toBe('a *»word«* b')
  })

  it('does nothing without a selection, or for other characters', () => {
    expect(type('a |b', '*')).toBe(false)
    expect(type('«word»', 'x')).toBe(false)
    expect(type('«word»', ')')).toBe(false)
  })

  it('surrounds every selection, or none when one is empty', () => {
    expect(type('«a» and «b»', '*')).toBe('*«a»* and *«b»*')
    expect(type('«a» and |b', '*')).toBe(false)
  })

  it('in code, only with brackets and quotes', () => {
    expect(type('```\nlet «x» = 1\n```', '*')).toBe(false)
    expect(type('```\nlet «x» = 1\n```', '(')).toBe('```\nlet («x») = 1\n```')
    expect(type('---\ntitle: «x»\n---\n', '_')).toBe(false)
  })
})
