import { describe, expect, it } from 'vitest'
import { parseLinkTarget } from './LinkTarget'

describe('parseLinkTarget', () => {
  it('reads a heading of this document', () => {
    expect(parseLinkTarget('#getting-started')).toEqual({
      kind: 'heading',
      fragment: 'getting-started'
    })
    expect(parseLinkTarget('#%C3%A9tape')).toEqual({ kind: 'heading', fragment: 'étape' })
  })

  it('reads web links', () => {
    expect(parseLinkTarget('https://example.com/a?b#c')).toEqual({
      kind: 'web',
      url: 'https://example.com/a?b#c'
    })
    expect(parseLinkTarget('mailto:someone@example.com')?.kind).toBe('web')
  })

  it('reads files, with a heading in them', () => {
    expect(parseLinkTarget('chapter-2.md')).toEqual({ kind: 'file', path: 'chapter-2.md' })
    expect(parseLinkTarget('../notes/a%20b.md#part-two')).toEqual({
      kind: 'file',
      path: '../notes/a b.md',
      fragment: 'part-two'
    })
    expect(parseLinkTarget('</Users/me/scan 1.pdf>')).toEqual({
      kind: 'file',
      path: '/Users/me/scan 1.pdf'
    })
  })

  it('reads file: URLs and Windows paths', () => {
    expect(parseLinkTarget('file:///Users/me/a%20b.md#x')).toEqual({
      kind: 'file',
      path: '/Users/me/a b.md',
      fragment: 'x'
    })
    expect(parseLinkTarget('file:///C:/notes/a.md')).toEqual({
      kind: 'file',
      path: 'C:/notes/a.md'
    })
    expect(parseLinkTarget('C:\\notes\\a.md')).toEqual({ kind: 'file', path: 'C:\\notes\\a.md' })
  })

  it('goes nowhere for other schemes and empty links', () => {
    expect(parseLinkTarget('javascript:alert(1)')).toBeUndefined()
    expect(parseLinkTarget('vscode://open')).toBeUndefined()
    expect(parseLinkTarget('')).toBeUndefined()
    expect(parseLinkTarget('#')).toBeUndefined()
  })
})
