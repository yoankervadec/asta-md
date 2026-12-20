import { describe, expect, it } from 'vitest'
import { ListEditor, type ListEdit } from './ListEditor'

/**
 * Test helpers: `^` marks the cursor, in the input and in the result. `show`
 * applies the edit to the whole document, so tests read as before and after.
 */
function editorAt(marked: string[], useTabs = false): ListEditor | undefined {
  const line = marked.findIndex((text) => text.includes('^'))
  const column = marked[line].indexOf('^')
  const lines = marked.map((text) => text.replace('^', ''))
  return ListEditor.at(lines, { line, column }, { useTabs })
}

function apply(marked: string[], edit: ListEdit | undefined): string[] | undefined {
  if (!edit) return undefined
  const lines = marked.map((text) => text.replace('^', ''))
  const first = edit.lines[0]
  const withCursor = first.slice(0, edit.cursor) + '^' + first.slice(edit.cursor)
  lines.splice(edit.start, edit.end - edit.start + 1, withCursor, ...edit.lines.slice(1))
  return lines
}

const indent = (marked: string[], useTabs = false): string[] | undefined =>
  apply(marked, editorAt(marked, useTabs)?.indent())
const outdent = (marked: string[], useTabs = false): string[] | undefined =>
  apply(marked, editorAt(marked, useTabs)?.outdent())

describe('ListEditor', () => {
  describe('where it acts', () => {
    it('acts in the marker or right after it, including a task box', () => {
      expect(editorAt(['- a', '^- b'])).toBeDefined()
      expect(editorAt(['- a', '- ^b'])).toBeDefined()
      expect(editorAt(['1. a', '10^. b'])).toBeDefined()
      expect(editorAt(['- a', '- [ ] ^b'])).toBeDefined()
      expect(editorAt(['- a', '- ^'])).toBeDefined()
      expect(editorAt(['- a', '-^'])).toBeDefined()
    })

    it('declines inside the text, on other lines, and before the marker', () => {
      expect(editorAt(['- a', '- b^'])).toBeUndefined()
      expect(editorAt(['- a', '- [ ] b^c'])).toBeUndefined()
      expect(editorAt(['- a', '  more^'])).toBeUndefined()
      expect(editorAt(['para^'])).toBeUndefined()
      expect(editorAt(['- a', ' ^ - b'])).toBeUndefined()
    })

    it('declines items with more than whitespace before the marker', () => {
      expect(editorAt(['> - a', '> - ^b'])).toBeUndefined()
    })
  })

  describe('indent (spaces)', () => {
    it("nests the item under the one above, at that item's text column", () => {
      expect(indent(['- a', '- ^b'])).toEqual(['- a', '  - ^b'])
      expect(indent(['1. a', '2. ^b'])).toEqual(['1. a', '   1. ^b'])
      expect(indent(['- [ ] a', '- [ ] ^b'])).toEqual(['- [ ] a', '  - [ ] ^b'])
    })

    it('works on an empty item and keeps the cursor after the marker', () => {
      expect(indent(['- a', '- ^'])).toEqual(['- a', '  - ^'])
      expect(indent(['- a', '-^'])).toEqual(['- a', '  -^'])
      expect(indent(['- ', '- ^'])).toEqual(['- ', '  - ^'])
    })

    it('keeps a cursor placed in the marker at its start', () => {
      expect(indent(['- a', '^- b'])).toEqual(['- a', '  ^- b'])
    })

    it('moves the children and continuation lines along', () => {
      expect(indent(['- a', '- ^b', '  more b', '', '  - c', '- d'])).toEqual([
        '- a',
        '  - ^b',
        '    more b',
        '',
        '    - c',
        '- d'
      ])
    })

    it('does nothing for the first item of a list', () => {
      expect(indent(['- ^a', '- b'])).toBeUndefined()
      expect(indent(['- a', '  - ^b'])).toBeUndefined()
    })

    it('continues the numbering of a list it joins, or starts at 1', () => {
      expect(indent(['1. a', '   1. x', '2. ^b'])).toEqual(['1. a', '   1. x', '   2. ^b'])
      expect(indent(['1. a', '   - x', '2. ^b'])).toEqual(['1. a', '   - x', '   1. ^b'])
      expect(indent(['1) a', '2) ^b'])).toEqual(['1) a', '   1) ^b'])
    })

    it('shifts the item text when its number changes width', () => {
      const items = Array.from({ length: 10 }, (_, index) => `${index + 1}. x`)
      items[9] = '10. ^y'
      const result = indent([...items, '    more y']) ?? []
      expect(result.slice(9)).toEqual(['   1. ^y', '      more y'])
    })
  })

  describe('outdent (spaces)', () => {
    it("moves the item back to its parent's level", () => {
      expect(outdent(['- a', '  - ^b'])).toEqual(['- a', '- ^b'])
      expect(outdent(['- a', '  - b', '    - ^c'])).toEqual(['- a', '  - b', '  - ^c'])
    })

    it('moves the children along', () => {
      expect(outdent(['- a', '  - ^b', '    more b', '    - c'])).toEqual([
        '- a',
        '- ^b',
        '  more b',
        '  - c'
      ])
    })

    it('does nothing for a top-level item', () => {
      expect(outdent(['- ^a'])).toBeUndefined()
    })

    it('numbers the item after its former parent', () => {
      expect(outdent(['1. a', '   1. ^b'])).toEqual(['1. a', '2. ^b'])
      expect(outdent(['- a', '  1. ^b'])).toEqual(['- a', '1. ^b'])
    })
  })

  describe('with tabs', () => {
    it('indents with a tab, moving the children along', () => {
      expect(indent(['- a', '- ^b', '\t- c'], true)).toEqual(['- a', '\t- ^b', '\t\t- c'])
      expect(indent(['1. a', '2. ^b'], true)).toEqual(['1. a', '\t1. ^b'])
    })

    it('adds tabs until the text column of a wide marker is reached', () => {
      const items = Array.from({ length: 101 }, (_, index) => `${index + 1}. x`)
      items[100] = '101. ^y'
      expect(indent(items, true)?.[100]).toBe('\t\t1. ^y')
    })

    it('outdents by removing a tab', () => {
      expect(outdent(['- a', '\t- ^b', '\t\t- c'], true)).toEqual(['- a', '- ^b', '\t- c'])
    })

    it('outdents an item nested with spaces by its parent width', () => {
      expect(outdent(['- a', '  - ^b'], true)).toEqual(['- a', '- ^b'])
    })
  })
})
