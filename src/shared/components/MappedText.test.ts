import { describe, expect, it } from 'vitest'
import { LineIndex } from '../text/LineIndex'
import { MappedText } from './MappedText'

describe('LineIndex', () => {
  it('finds the line of an offset, a line break counting with its line', () => {
    const index = new LineIndex('ab\ncd\n\nef')
    expect(index.lineCount).toBe(4)
    expect([0, 1, 2, 3, 5, 6, 7, 8].map((offset) => index.lineAt(offset))).toEqual([
      0, 0, 0, 1, 1, 2, 3, 3
    ])
  })
})

describe('MappedText', () => {
  //                  0          1        2          3      4
  const document = 'intro\n<Call />\nmiddle\n<Big>\nx\n</Big>\nend'
  const lines = new LineIndex(document)

  it('maps copied text line for line', () => {
    const text = new MappedText()
    text.append('middle\n', { copiedFrom: document.indexOf('middle') })
    const source = text.sourceLines(lines)
    expect(source.range(0, 1)).toEqual({ from: 2, to: 3 })
  })

  it('maps all the lines of a call output to the lines of the call', () => {
    const text = new MappedText()
    const from = document.indexOf('<Big>')
    const to = document.indexOf('</Big>') + '</Big>'.length
    text.append('one\n\ntwo\n\nthree', { producedFrom: from, to })
    const source = text.sourceLines(lines)
    expect(source.range(0, 1)).toEqual({ from: 3, to: 6 })
    expect(source.range(4, 5)).toEqual({ from: 3, to: 6 })
  })

  it('shifts the lines after an output taller or shorter than its call', () => {
    const text = new MappedText()
    text.append('intro\n', { copiedFrom: 0 })
    const call = document.indexOf('<Call />')
    text.append('a\nb\nc', { producedFrom: call, to: call + '<Call />'.length })
    text.append('\nmiddle\n', { copiedFrom: call + '<Call />'.length })
    const big = document.indexOf('<Big>')
    text.append('PLACEHOLDER', { producedFrom: big, to: document.indexOf('end') - 1 })
    text.append('\nend', { copiedFrom: document.indexOf('end') - 1 })
    const source = text.sourceLines(lines)
    expect(text.text).toBe('intro\na\nb\nc\nmiddle\nPLACEHOLDER\nend')
    expect(source.range(0, 1)).toEqual({ from: 0, to: 1 })
    expect(source.range(1, 4)).toEqual({ from: 1, to: 2 })
    expect(source.range(4, 5)).toEqual({ from: 2, to: 3 })
    expect(source.range(5, 6)).toEqual({ from: 3, to: 6 })
    expect(source.range(6, 7)).toEqual({ from: 6, to: 7 })
    // A block spanning several lines covers all of theirs.
    expect(source.range(3, 6)).toEqual({ from: 1, to: 6 })
  })

  it('puts a final empty line where the text before it ends', () => {
    const text = new MappedText()
    text.append('intro\n', { copiedFrom: 0 })
    expect(text.sourceLines(lines).range(1, 2)).toEqual({ from: 1, to: 1 })
  })

  it('keeps ranges asked past the end of the text on its last line', () => {
    const text = new MappedText()
    text.append('intro', { copiedFrom: 0 })
    expect(text.sourceLines(lines).range(0, 9)).toEqual({ from: 0, to: 1 })
  })
})
