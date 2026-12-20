import { indentUnit } from '@codemirror/language'
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state'
import { markdown } from '@codemirror/lang-markdown'
import { describe, expect, it } from 'vitest'
import {
  expandLineSelection,
  indentOrInsertTab,
  insertLineAbove,
  toggleCommentInside
} from './editingCommands'

/**
 * Test helper: `|` marks a cursor, `[` `]` mark a selection (anchor, head).
 * Several markers create several ranges.
 */
function stateOf(marked: string, unit = '  '): EditorState {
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
    extensions: [EditorState.allowMultipleSelections.of(true), indentUnit.of(unit), markdown()]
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

function run(command: StateCommand, marked: string, unit = '  '): string {
  let state = stateOf(marked, unit)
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
  it('inserts a tab character when the indent unit is a tab', () => {
    expect(run(indentOrInsertTab, '|x', '\t')).toBe('\t|x')
    expect(run(indentOrInsertTab, 'a|x', '\t')).toBe('a\t|x')
    expect(run(indentOrInsertTab, '[ab]c', '\t')).toBe('\t|c')
  })

  it('indents a multi-line selection with tabs when the indent unit is a tab', () => {
    expect(run(indentOrInsertTab, '[a\nb]', '\t')).toBe('\t[a\n\tb]')
  })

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

describe('toggleCommentInside', () => {
  it('puts the cursor inside a new comment on an empty line', () => {
    expect(run(toggleCommentInside, '|')).toBe('<!-- | -->')
  })

  it('moves a cursor from the start of the line into the comment', () => {
    expect(run(toggleCommentInside, '|abc')).toBe('<!-- |abc -->')
    expect(run(toggleCommentInside, '|  abc')).toBe('  <!-- |abc -->')
  })

  it('leaves other cursors where they were in the text', () => {
    expect(run(toggleCommentInside, 'a|bc')).toBe('<!-- a|bc -->')
    expect(run(toggleCommentInside, 'abc|')).toBe('<!-- abc| -->')
  })

  it('uncomments without moving the cursor out of the text', () => {
    expect(run(toggleCommentInside, '<!-- a|bc -->')).toBe('a|bc')
  })

  it('handles several cursors', () => {
    expect(run(toggleCommentInside, '|a\n|b')).toBe('<!-- |a -->\n<!-- |b -->')
  })
})
