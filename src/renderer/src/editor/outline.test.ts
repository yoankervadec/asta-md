import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { frontMatterSyntax } from './frontMatter'
import { documentHeadings, headingAt, headingForAnchor, sectionTrail } from './outline'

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

describe('headingForAnchor', () => {
  const s = state('# Intro\n\n## Notes\n\n## Notes\n\n## Getting *Started*')

  it('finds a heading by its anchor, repeats numbered as in the preview', () => {
    expect(headingForAnchor(s, 'notes')?.from).toBe(documentHeadings(s)[1].from)
    expect(headingForAnchor(s, 'notes-1')?.from).toBe(documentHeadings(s)[2].from)
    expect(headingForAnchor(s, 'getting-started')?.text).toBe('Getting Started')
  })

  it('matches an anchor written as the heading reads', () => {
    expect(headingForAnchor(s, 'Getting Started')?.text).toBe('Getting Started')
  })

  it('finds nothing for an unknown anchor', () => {
    expect(headingForAnchor(s, 'missing')).toBeUndefined()
  })
})

describe('sectionTrail', () => {
  const doc = '# Intro\n\n## Setup\n\n### Mac\n\ntext\n\n## Use\n\nmore\n\n# Next'
  const s = state(doc)
  const trail = (text: string): string[] =>
    sectionTrail(documentHeadings(s), doc.indexOf(text)).map((h) => h.text)

  it('lists the headings of every section holding the position, outermost first', () => {
    expect(trail('text')).toEqual(['Intro', 'Setup', 'Mac'])
    expect(trail('more')).toEqual(['Intro', 'Use'])
    expect(trail('# Next')).toEqual(['Next'])
  })

  it('is empty before the first heading, and skips missing levels', () => {
    expect(sectionTrail(documentHeadings(state('text\n\n# A')), 0)).toEqual([])
    const skipped = state('## Two\n\n#### Four\n\nx')
    expect(sectionTrail(documentHeadings(skipped), skipped.doc.length).map((h) => h.text)).toEqual([
      'Two',
      'Four'
    ])
  })
})
