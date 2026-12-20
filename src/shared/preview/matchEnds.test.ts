import { describe, expect, it } from 'vitest'
import { matchEnds } from './matchEnds'

describe('matchEnds', () => {
  it('keeps everything when nothing changed', () => {
    expect(matchEnds(['a', 'b'], ['a', 'b'])).toEqual({ prefix: 2, suffix: 0 })
  })

  it('finds one changed item in the middle', () => {
    expect(matchEnds(['a', 'b', 'c'], ['a', 'X', 'c'])).toEqual({ prefix: 1, suffix: 1 })
  })

  it('handles items added or removed', () => {
    expect(matchEnds(['a', 'c'], ['a', 'b', 'c'])).toEqual({ prefix: 1, suffix: 1 })
    expect(matchEnds(['a', 'b', 'c'], ['a', 'c'])).toEqual({ prefix: 1, suffix: 1 })
  })

  it('never lets the ends overlap when items repeat', () => {
    expect(matchEnds(['a', 'a'], ['a', 'a', 'a'])).toEqual({ prefix: 2, suffix: 0 })
    expect(matchEnds(['x', 'a'], ['a'])).toEqual({ prefix: 0, suffix: 1 })
  })

  it('handles empty lists', () => {
    expect(matchEnds([], ['a'])).toEqual({ prefix: 0, suffix: 0 })
  })
})
