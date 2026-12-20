import { markdown } from '@codemirror/lang-markdown'
import { codeFolding, foldEffect, foldedRanges } from '@codemirror/language'
import { EditorState, Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { positionOfLine, revealPosition } from './reveal'

describe('positionOfLine', () => {
  const doc = Text.of(['first line', 'a long paragraph', 'that wraps here', '', 'last'])

  it('is the start of the line without a word', () => {
    expect(positionOfLine(doc, 1)).toBe(doc.line(2).from)
  })

  it('puts the cursor on the word', () => {
    expect(positionOfLine(doc, 1, 'paragraph')).toBe(doc.line(2).from + 7)
  })

  it('finds the word on a nearby line', () => {
    expect(positionOfLine(doc, 1, 'wraps')).toBe(doc.line(3).from + 5)
  })

  it('tells repeats of the word apart by the text before it', () => {
    const repeated = Text.of(['one two one three'])
    expect(positionOfLine(repeated, 0, 'one', 'two ')).toBe(8)
    expect(positionOfLine(repeated, 0, 'one', 'not there ')).toBe(0)
  })

  it('falls back to the line start when the word is not near', () => {
    expect(positionOfLine(doc, 4, 'first')).toBe(doc.line(5).from)
  })

  it('stays inside the document', () => {
    expect(positionOfLine(doc, 99)).toBe(doc.line(5).from)
    expect(positionOfLine(doc, -3)).toBe(0)
  })
})

describe('revealPosition', () => {
  function state(doc: string): EditorState {
    return EditorState.create({ doc, extensions: [markdown(), codeFolding()] })
  }

  it('moves the cursor and opens the folds that hide the position', () => {
    const doc = '# A\n\nhidden\n\n# B'
    let s = state(doc)
    s = s.update({ effects: foldEffect.of({ from: 3, to: 12 }) }).state
    const target = doc.indexOf('hidden')
    s = s.update(revealPosition(s, target, 'top')).state
    expect(s.selection.main.head).toBe(target)
    expect(foldedRanges(s).size).toBe(0)
  })

  it('leaves a fold that starts on the target line alone', () => {
    let s = state('# A\n\ntext')
    s = s.update({ effects: foldEffect.of({ from: 3, to: 9 }) }).state
    s = s.update(revealPosition(s, 0, 'nearest')).state
    expect(foldedRanges(s).size).toBe(1)
  })
})
