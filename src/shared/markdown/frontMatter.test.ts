import { describe, expect, it } from 'vitest'
import { readFrontMatterValue, setFrontMatterValue, type TextChange } from './frontMatter'

function apply(text: string, change: TextChange | undefined): string {
  if (!change) return text
  return text.slice(0, change.from) + change.insert + text.slice(change.to)
}

describe('readFrontMatterValue', () => {
  it('reads a top-level key', () => {
    expect(readFrontMatterValue('---\ntitle: Week 3\nenv: lecture\n---\n# Hi', 'env')).toBe(
      'lecture'
    )
  })

  it('accepts "..." as the closing fence, quotes, comments and CRLF', () => {
    expect(readFrontMatterValue('---\nenv: lecture\n...\n', 'env')).toBe('lecture')
    expect(readFrontMatterValue('---\nenv: "my notes"\n---\n', 'env')).toBe('my notes')
    expect(readFrontMatterValue("---\nenv: 'a'\n---\n", 'env')).toBe('a')
    expect(readFrontMatterValue('---\nenv: lecture # course\n---\n', 'env')).toBe('lecture')
    expect(readFrontMatterValue('---\r\nenv: lecture\r\n---\r\n', 'env')).toBe('lecture')
  })

  it('ignores nested keys, other keys, and documents without front matter', () => {
    expect(readFrontMatterValue('---\nmeta:\n  env: x\n---\n', 'env')).toBeUndefined()
    expect(readFrontMatterValue('---\nenvironment: x\n---\n', 'env')).toBeUndefined()
    expect(readFrontMatterValue('# Title\n\nenv: x\n', 'env')).toBeUndefined()
    expect(readFrontMatterValue('---\nenv: x\n', 'env')).toBeUndefined() // never closed
    expect(readFrontMatterValue('---\nenv:\n---\n', 'env')).toBeUndefined()
  })
})

describe('setFrontMatterValue', () => {
  it('creates the block when there is none', () => {
    expect(apply('# Hi\n', setFrontMatterValue('# Hi\n', 'env', 'lecture'))).toBe(
      '---\nenv: lecture\n---\n\n# Hi\n'
    )
    expect(apply('', setFrontMatterValue('', 'env', 'lecture'))).toBe('---\nenv: lecture\n---\n')
  })

  it('adds the key at the top of an existing block', () => {
    const text = '---\ntitle: Week 3\n---\n# Hi'
    expect(apply(text, setFrontMatterValue(text, 'env', 'lecture'))).toBe(
      '---\nenv: lecture\ntitle: Week 3\n---\n# Hi'
    )
  })

  it('replaces only the value line', () => {
    const text = '---\ntitle: Week 3\nenv: lecture\n---\n# Hi'
    expect(apply(text, setFrontMatterValue(text, 'env', 'journal'))).toBe(
      '---\ntitle: Week 3\nenv: journal\n---\n# Hi'
    )
    expect(setFrontMatterValue(text, 'env', 'lecture')).toBeUndefined()
  })

  it('removes the key, and the block when it was all there was', () => {
    const shared = '---\ntitle: Week 3\nenv: lecture\n---\n# Hi'
    expect(apply(shared, setFrontMatterValue(shared, 'env', null))).toBe(
      '---\ntitle: Week 3\n---\n# Hi'
    )
    const alone = '---\nenv: lecture\n---\n\n# Hi'
    expect(apply(alone, setFrontMatterValue(alone, 'env', null))).toBe('# Hi')
    expect(setFrontMatterValue('# Hi', 'env', null)).toBeUndefined()
  })

  it('round-trips with readFrontMatterValue', () => {
    let text = '# Notes\n'
    for (const value of ['lecture', 'journal']) {
      text = apply(text, setFrontMatterValue(text, 'env', value))
      expect(readFrontMatterValue(text, 'env')).toBe(value)
    }
    text = apply(text, setFrontMatterValue(text, 'env', null))
    expect(text).toBe('# Notes\n')
  })
})
