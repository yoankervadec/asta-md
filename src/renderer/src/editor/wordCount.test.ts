import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { frontMatterSyntax } from './frontMatter'
import { countProse, countWords, describeCount, readingMinutes } from './wordCount'

function words(doc: string, from?: number, to?: number): number {
  const state = EditorState.create({
    doc,
    extensions: markdown({ base: markdownLanguage, extensions: frontMatterSyntax })
  })
  return countProse(state, from, to).words
}

describe('countWords', () => {
  it('keeps contractions and hyphenated words whole', () => {
    expect(countWords("l'été, well-known don't 42")).toBe(4)
  })
})

describe('countProse', () => {
  it('counts the prose of headings, paragraphs, lists and quotes', () => {
    expect(words('# Two words\n\nThree more words.\n\n- one\n- two\n\n> quoted')).toBe(8)
  })

  it('leaves out front matter, code and HTML', () => {
    const doc =
      '---\ntitle: My notes\n---\n\nOne `code here` two\n\n```\nlots of code\n```\n\n<div class="x">three</div>'
    expect(words(doc)).toBe(3)
  })

  it('counts link text, not destinations, and not list numbers', () => {
    expect(words('See [the docs](https://example.com/very/long) now\n\n1. first\n2. second')).toBe(
      6
    )
  })

  it('counts a range', () => {
    const doc = 'one two three four'
    expect(words(doc, 4, 13)).toBe(2)
  })

  it('counts characters without line breaks', () => {
    const state = EditorState.create({ doc: 'ab\ncd', extensions: markdown() })
    expect(countProse(state).characters).toBe(4)
  })
})

describe('readingMinutes', () => {
  it('rounds up', () => {
    expect(readingMinutes(0)).toBe(0)
    expect(readingMinutes(1)).toBe(1)
    expect(readingMinutes(461)).toBe(3)
  })
})

describe('describeCount', () => {
  it('names words, characters and reading time', () => {
    expect(describeCount({ words: 2092, characters: 12345 })).toBe(
      '2,092 words, 12,345 characters, 10 min read'
    )
    expect(describeCount({ words: 1, characters: 1 })).toBe('1 word, 1 character, 1 min read')
    expect(describeCount({ words: 0, characters: 0 })).toBe('0 words, 0 characters')
  })
})
