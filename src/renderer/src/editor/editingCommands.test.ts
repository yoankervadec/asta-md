import { indentUnit } from '@codemirror/language'
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { expandLineSelection, indentOrInsertTab, insertLineAbove } from './editingCommands'

/**
 * Test helper: `|` marks a cursor, `[` `]` mark a selection (anchor, head).
 * Several markers create several ranges.
 */
function stateOf(marked: string): EditorState {
  const ranges: { anchor: number; head: number }[] = []
  let doc = ''
  let anchor = -1
  for (const char of marked) {
    if (char === '|') ranges.push({ anchor: doc.length, head: doc.length })
    else if (char === '[') anchor = doc.length
    else if (char === ']') ranges.push({ anchor, head: doc.length })
    else doc += char
  }
  return EditorState.create({
    doc,
    selection: EditorSelection.create(ranges.map((r) => EditorSelection.range(r.anchor, r.head))),
    extensions: [EditorState.allowMultipleSelections.of(true), indentUnit.of('  ')]
  })
}

function markedOf(state: EditorState): string {
  const marks: { pos: number; text: string }[] = []
  for (const r of state.selection.ranges) {
    if (r.empty) marks.push({ pos: r.head, text: '|' })
    else marks.push({ pos: r.from, text: '[' }, { pos: r.to, text: ']' })
  }
  let doc = state.doc.toString()
  for (const m of marks.sort((a, b) => b.pos - a.pos)) {
    doc = doc.slice(0, m.pos) + m.text + doc.slice(m.pos)
  }
  return doc
}

function run(command: StateCommand, marked: string): string {
  let state = stateOf(marked)
  command({ state, dispatch: (tr) => (state = tr.state) })
  return markedOf(state)
}

describe('insertLineAbove', () => {
  it('keeps the indentation of the current line', () => {
    expect(run(insertLineAbove, 'a\n    b|c')).toBe('a\n    |\n    bc')
  })

  it('works on the first line', () => {
    expect(run(insertLineAbove, 'ab|c')).toBe('|\nabc')
  })
})

describe('expandLineSelection', () => {
  it('selects the whole line including its line break', () => {
    expect(run(expandLineSelection, 'one\nt|wo\nthree')).toBe('one\n[two\n]three')
  })

  it('extends to the next line when pressed again', () => {
    expect(run(expandLineSelection, 'one\n[two\n]three\nfour')).toBe('one\n[two\nthree\n]four')
  })

  it('stops at the end of the document', () => {
    expect(run(expandLineSelection, 'one\n[two]')).toBe('one\n[two]')
  })
})

describe('indentOrInsertTab', () => {
  it('inserts spaces up to the next tab stop', () => {
    expect(run(indentOrInsertTab, '|x')).toBe('  |x')
    expect(run(indentOrInsertTab, 'a|x')).toBe('a |x')
  })

  it('replaces a selection within a line', () => {
    expect(run(indentOrInsertTab, '[ab]c')).toBe('  |c')
  })

  it('indents every line of a multi-line selection', () => {
    expect(run(indentOrInsertTab, '[a\nb]')).toBe('  [a\n  b]')
  })

  it('handles several cursors', () => {
    expect(run(indentOrInsertTab, '|a\n|b')).toBe('  |a\n  |b')
  })
})
