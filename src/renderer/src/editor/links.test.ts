import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { linkAt } from './links'

/** The link's destination at `|`. */
function hrefAt(marked: string): string | undefined {
  const pos = marked.indexOf('|')
  const state = EditorState.create({
    doc: marked.replace('|', ''),
    extensions: markdown({ base: markdownLanguage })
  })
  ensureSyntaxTree(state, state.doc.length)
  return linkAt(state, pos)?.href
}

describe('linkAt', () => {
  it('finds inline links and images, on their text or destination', () => {
    expect(hrefAt('see [the |docs](docs.md#intro)')).toBe('docs.md#intro')
    expect(hrefAt('see [the docs](do|cs.md)')).toBe('docs.md')
    expect(hrefAt('![alt](im|g.png "title")')).toBe('img.png')
  })

  it('follows reference links to their definition', () => {
    expect(hrefAt('read [the |guide][g]\n\n[g]: guide.md')).toBe('guide.md')
    expect(hrefAt('read [Gui|de]\n\n[guide]: guide.md')).toBe('guide.md')
  })

  it('finds autolinks, bare URLs and definitions', () => {
    expect(hrefAt('<https://exa|mple.com>')).toBe('https://example.com')
    expect(hrefAt('go to https://exa|mple.com now')).toBe('https://example.com')
    expect(hrefAt('[g]: gui|de.md')).toBe('guide.md')
  })

  it('finds nothing in plain text', () => {
    expect(hrefAt('just te|xt')).toBeUndefined()
    expect(hrefAt('[undefined |ref]')).toBeUndefined()
  })
})
