import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { frontMatterSyntax } from './frontMatter'
import { documentHeadings, headingAt, plainText } from './outline'

function state(doc: string): EditorState {
  return EditorState.create({
    doc,
    extensions: markdown({ base: markdownLanguage, extensions: frontMatterSyntax })
  })
}

function outline(doc: string): string[] {
  return documentHeadings(state(doc)).map((h) => `${h.level} ${h.text}`)
}

describe('documentHeadings', () => {
  it('lists ATX and setext headings in order, with their levels', () => {
    expect(outline('# One\n\ntext\n\n## Two ##\n\nThree\n-----\n\n###### Six')).toEqual([
      '1 One',
      '2 Two',
      '2 Three',
      '6 Six'
    ])
  })

  it('skips code blocks, front matter and empty headings', () => {
    const doc = '---\ntitle: x\n---\n\n```\n# not a heading\n```\n\n#\n\n# Real'
    expect(outline(doc)).toEqual(['1 Real'])
  })

  it('finds headings inside quotes and lists', () => {
    expect(outline('> # Quoted\n\n- ## Listed')).toEqual(['1 Quoted', '2 Listed'])
  })

  it('gives the position of the heading', () => {
    const doc = 'intro\n\n## Title'
    expect(documentHeadings(state(doc))[0].from).toBe(doc.indexOf('##'))
  })
})

describe('plainText', () => {
  it('drops inline markup', () => {
    expect(plainText('A **bold** [link](u) and `code` <b>tag</b> \\*star')).toBe(
      'A bold link and code tag *star'
    )
  })

  it('keeps a lone star or underscore', () => {
    expect(plainText('2 * 3 and snake_case')).toBe('2 * 3 and snake_case')
  })
})

describe('headingAt', () => {
  const headings = documentHeadings(state('intro\n\n# A\n\ntext\n\n# B\n\nmore'))

  it('is -1 before the first heading', () => {
    expect(headingAt(headings, 0)).toBe(-1)
  })

  it('is the last heading at or before the position', () => {
    expect(headingAt(headings, headings[0].from)).toBe(0)
    expect(headingAt(headings, headings[1].from + 5)).toBe(1)
  })
})
