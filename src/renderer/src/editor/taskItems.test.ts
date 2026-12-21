import { EditorSelection, EditorState, Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { setTaskEdit } from './taskItems'

const DOC = 'Tasks\n\n- [ ] one\n- [x] two'

describe('setTaskEdit', () => {
  it('ticks and clears a box, leaving the cursor where it was', () => {
    const state = EditorState.create({ doc: DOC, selection: EditorSelection.cursor(2) })
    const ticked = state.update(setTaskEdit(state.doc, { line: 2, done: true })!).state
    expect(ticked.doc.toString()).toBe('Tasks\n\n- [x] one\n- [x] two')
    expect(ticked.selection.main.head).toBe(2)
    const cleared = setTaskEdit(ticked.doc, { line: 3, done: false })!
    expect(ticked.update(cleared).state.doc.toString()).toBe('Tasks\n\n- [x] one\n- [ ] two')
  })

  it('does nothing for a line that is no task, or a box already so', () => {
    const doc = Text.of(DOC.split('\n'))
    expect(setTaskEdit(doc, { line: 0, done: true })).toBeUndefined()
    expect(setTaskEdit(doc, { line: 3, done: true })).toBeUndefined()
    expect(setTaskEdit(doc, { line: 9, done: true })).toBeUndefined()
  })
})
