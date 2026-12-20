import { markdown } from '@codemirror/lang-markdown'
import { indentUnit } from '@codemirror/language'
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { listIndent, listOutdent } from './listCommands'

/*
 * The list logic is tested in ListEditor.test.ts. These tests cover what this file
 * adds: finding the list in the editor's syntax tree, and declining the key.
 * `|` marks the cursor. `run` gives undefined when the command declined.
 */
function run(command: StateCommand, marked: string, unit = '  '): string | undefined {
  const cursor = marked.indexOf('|')
  let state = EditorState.create({
    doc: marked.replace('|', ''),
    selection: EditorSelection.cursor(cursor),
    extensions: [indentUnit.of(unit), markdown()]
  })
  const handled = command({ state, dispatch: (tr) => (state = tr.state) })
  if (!handled) return undefined
  const head = state.selection.main.head
  const doc = state.doc.toString()
  return doc.slice(0, head) + '|' + doc.slice(head)
}

describe('listIndent', () => {
  it('nests an item inside a document', () => {
    expect(run(listIndent, 'Intro\n\n- a\n- |b\n\nOutro')).toBe('Intro\n\n- a\n  - |b\n\nOutro')
  })

  it('works on an empty last item at the end of the document', () => {
    expect(run(listIndent, '- a\n- |')).toBe('- a\n  - |')
  })

  it('sees the whole list from a nested item', () => {
    expect(run(listIndent, '- a\n  - b\n  - |c\n- d')).toBe('- a\n  - b\n    - |c\n- d')
  })

  it('indents with a tab when the indent unit is a tab', () => {
    expect(run(listIndent, '- a\n- |b', '\t')).toBe('- a\n\t- |b')
  })

  it('declines away from the start of an item, outside lists and in quotes', () => {
    expect(run(listIndent, '- a\n- b|')).toBeUndefined()
    expect(run(listIndent, 'para|')).toBeUndefined()
    expect(run(listIndent, '> - a\n> - |b')).toBeUndefined()
  })

  it('takes the key without changes on the first item', () => {
    expect(run(listIndent, '- |a')).toBe('- |a')
  })
})

describe('listOutdent', () => {
  it('moves a nested item back', () => {
    expect(run(listOutdent, '- a\n  - |b\n- c')).toBe('- a\n- |b\n- c')
  })
})
