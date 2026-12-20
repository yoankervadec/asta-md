import { Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { asParagraph } from './ImagePaster'

/** The document with `text` inserted as a paragraph at `|`. */
function drop(marked: string, text = 'IMG'): string {
  const pos = marked.indexOf('|')
  const doc = Text.of(marked.replace('|', '').split('\n'))
  const insert = asParagraph(doc, pos, text)
  return doc.sliceString(0, pos) + insert + doc.sliceString(pos)
}

describe('asParagraph', () => {
  it('needs nothing between blank lines', () => {
    expect(drop('a\n\n|\n\nb')).toBe('a\n\nIMG\n\nb')
  })

  it('separates it from the text on its line', () => {
    expect(drop('a\n\n|End.')).toBe('a\n\nIMG\n\nEnd.')
    expect(drop('Some| text')).toBe('Some\n\nIMG\n\n text')
  })

  it('adds a blank line next to a paragraph on the line before or after', () => {
    expect(drop('a\n|\nb')).toBe('a\n\nIMG\n\nb')
  })

  it('adds nothing at the ends of the document', () => {
    expect(drop('|')).toBe('IMG')
  })
})
