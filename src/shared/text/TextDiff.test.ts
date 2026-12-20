import { describe, expect, it } from 'vitest'
import { applyEdits, diffText } from './TextDiff'

function roundTrip(before: string, after: string): void {
  expect(applyEdits(before, diffText(before, after))).toBe(after)
}

describe('diffText', () => {
  it('returns nothing for identical texts', () => {
    expect(diffText('a\nb\n', 'a\nb\n')).toEqual([])
  })

  it('edits only the changed characters of a line', () => {
    expect(diffText('one\ntwo   \nthree\n', 'one\ntwo\nthree\n')).toEqual([
      { from: 7, to: 10, insert: '' }
    ])
  })

  it('keeps separate edits for separate changes', () => {
    const edits = diffText('# a\nx\n* b\ny\n', '# a\nx\n- b\ny\n\n')
    expect(edits).toHaveLength(2)
  })

  it('round-trips insertions, deletions and replacements', () => {
    roundTrip('a\n\n\n\nb', 'a\n\nb\n')
    roundTrip('#A\ntext', '# A\n\ntext\n')
    roundTrip('', 'new\n')
    roundTrip('old\n', '')
    roundTrip('|a|b|\n|-|-|\n', '| a   | b   |\n| --- | --- |\n')
    roundTrip('x\ny\nz\n', 'z\ny\nx\n')
  })

  it('round-trips large, mostly different texts', () => {
    const before = Array.from({ length: 3000 }, (_, i) => `line ${i}`).join('\n')
    const after = Array.from({ length: 3000 }, (_, i) => `row ${i * 7}`).join('\n')
    roundTrip(before, after)
  })
})
