import { describe, expect, it } from 'vitest'
import { TableEditor, type TableEdit } from './TableEditor'

/**
 * Test helpers: `^` marks the cursor (a pipe is table syntax). Results are shown
 * the same way, with `[` `]` around a selected cell's text.
 */
function editorAt(...marked: string[]): TableEditor {
  const line = marked.findIndex((text) => text.includes('^'))
  const column = marked[line].indexOf('^')
  const lines = marked.map((text) => text.replace('^', ''))
  const editor = TableEditor.at(lines, { line, column })
  if (!editor) throw new Error('not a table')
  return editor
}

function show(edit: TableEdit): string[] {
  const { line, from, to } = edit.selection
  return edit.lines.map((text, index) => {
    if (index !== line) return text
    const mark = from === to ? '^' : `[${text.slice(from, to)}]`
    return text.slice(0, from) + mark + text.slice(to)
  })
}

describe('TableEditor', () => {
  it('Tab aligns the table and selects the next cell', () => {
    expect(show(editorAt('|a^|b|', '|-|-|', '|1|2|').nextCell())).toEqual([
      '| a   | [b]   |',
      '| --- | --- |',
      '| 1   | 2   |'
    ])
  })

  it('Tab at the end of a row goes to the next row', () => {
    expect(show(editorAt('|a|b^|', '|-|-|', '|1|2|').nextCell())[2]).toBe('| [1]   | 2   |')
  })

  it('Tab past the last cell adds a row', () => {
    expect(show(editorAt('|a|b|', '|-|-|', '|1|2^|').nextCell())).toEqual([
      '| a   | b   |',
      '| --- | --- |',
      '| 1   | 2   |',
      '| ^    |     |'
    ])
  })

  it('Shift+Tab goes back, across rows, and stops at the first cell', () => {
    expect(show(editorAt('|a|b|', '|-|-|', '|^1|2|').previousCell())[0]).toBe('| a   | [b]   |')
    expect(show(editorAt('|^a|b|', '|-|-|').previousCell())[0]).toBe('| [a]   | b   |')
  })

  it('Enter adds a row below and moves to its first cell', () => {
    expect(show(editorAt('|a|b|', '|-|-|', '|1^|2|', '|3|4|').newRow())).toEqual([
      '| a   | b   |',
      '| --- | --- |',
      '| 1   | 2   |',
      '| ^    |     |',
      '| 3   | 4   |'
    ])
  })

  it('Enter on the header adds the first body row', () => {
    expect(show(editorAt('|a^|b|', '|-|-|', '|1|2|').newRow())[2]).toBe('| ^    |     |')
  })

  it('Enter on an empty last row removes it and leaves the table', () => {
    expect(show(editorAt('|a|b|', '|-|-|', '|1|2|', '| ^ | |').newRow())).toEqual([
      '| a   | b   |',
      '| --- | --- |',
      '| 1   | 2   |',
      '',
      '^'
    ])
  })

  it('keeps the indent of a table inside a list item', () => {
    expect(show(editorAt('  |a^|b|', '  |-|-|').nextCell())[0]).toBe('  | a   | [b]   |')
  })

  it('places the cursor correctly after wide characters and alignment', () => {
    expect(show(editorAt('|日本^|x|', '|-|-:|').nextCell())[0]).toBe('| 日本 |   [x] |')
  })

  describe('createFromHeader', () => {
    it('turns a row of cells into a table', () => {
      const edit = TableEditor.createFromHeader('| Name | Age |')
      expect(edit && show(edit)).toEqual(['| Name | Age |', '| ---- | --- |', '| ^     |     |'])
    })

    it('ignores lines that are not a row of cells', () => {
      expect(TableEditor.createFromHeader('a | b')).toBeUndefined()
      expect(TableEditor.createFromHeader('| a')).toBeUndefined()
      expect(TableEditor.createFromHeader('| |')).toBeUndefined()
    })
  })
})
