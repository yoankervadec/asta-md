import { describe, expect, it } from 'vitest'
import { fuzzyMatch } from './fuzzyMatch'

function rank(query: string, texts: string[]): string[] {
  return texts
    .map((text) => ({ text, match: fuzzyMatch(query, text) }))
    .filter((r) => r.match)
    .sort((a, b) => b.match!.score - a.match!.score)
    .map((r) => r.text)
}

describe('fuzzyMatch', () => {
  it('matches subsequences, ignoring case and spaces in the query', () => {
    expect(fuzzyMatch('fsave', 'File: Save')).not.toBeNull()
    expect(fuzzyMatch('F SAVE', 'File: Save')).not.toBeNull()
    expect(fuzzyMatch('xyz', 'File: Save')).toBeNull()
  })

  it('matches everything with an empty query', () => {
    expect(fuzzyMatch('', 'File: Save')).toEqual({ score: 0, positions: [] })
  })

  it('prefers word starts', () => {
    expect(fuzzyMatch('fs', 'File: Save')!.positions).toEqual([0, 6])
    expect(rank('fs', ['Edit: Find Selection', 'File: Save'])[0]).toBe('File: Save')
  })

  it('prefers consecutive characters to scattered ones', () => {
    expect(rank('wrap', ['View: Word Wrap', 'Edit: Insert Line Above'])[0]).toBe('View: Word Wrap')
    expect(fuzzyMatch('wrap', 'View: Word Wrap')!.positions).toEqual([11, 12, 13, 14])
  })

  it('does not jump to a word start the rest of the query cannot follow', () => {
    // "s" could jump to "Save", but then "el" would not fit.
    expect(fuzzyMatch('sel', 'Selection: Save')!.positions).toEqual([0, 1, 2])
  })

  it('ranks an exact title above a longer one', () => {
    expect(rank('fold', ['View: Fold All', 'View: Fold'])[0]).toBe('View: Fold')
  })
})
