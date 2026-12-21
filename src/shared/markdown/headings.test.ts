import { describe, expect, it } from 'vitest'
import { markdownHeadings, plainText, withAnchors } from './headings'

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

describe('markdownHeadings', () => {
  const outline = (text: string): string[] =>
    markdownHeadings(text).map((h) => `${h.level} ${h.text}`)

  it('lists ATX and setext headings in order, with their levels', () => {
    expect(outline('# One\n\ntext\n\n## Two ##\n\nThree\n-----\n\n###### Six')).toEqual([
      '1 One',
      '2 Two',
      '2 Three',
      '6 Six'
    ])
  })

  it('skips code blocks, front matter and empty headings', () => {
    const text = '---\ntitle: x\n---\n\n```\n# not a heading\n```\n\n#\n\n# Real **one**'
    expect(outline(text)).toEqual(['1 Real one'])
  })
})

describe('withAnchors', () => {
  it('gives the preview anchors, numbering repeats', () => {
    const anchors = withAnchors(markdownHeadings('# Getting Started!\n\n## Notes\n\n## Notes'))
    expect(anchors.map((h) => h.anchor)).toEqual(['getting-started', 'notes', 'notes-1'])
  })
})
