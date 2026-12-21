import { describe, expect, it } from 'vitest'
import { setTaskBox, taskBoxState } from './taskItem'

describe('taskBoxState', () => {
  it('reads the box at the start of an item text', () => {
    expect(taskBoxState('[ ] a')).toBe(false)
    expect(taskBoxState('[X] a')).toBe(true)
    expect(taskBoxState('[x]')).toBe(true)
    expect(taskBoxState('[x]a')).toBeUndefined()
    expect(taskBoxState('a [x]')).toBeUndefined()
  })
})

describe('setTaskBox', () => {
  it('finds the mark to change, after quotes and list markers', () => {
    expect(setTaskBox('- [ ] a', true)).toEqual({ column: 3, insert: 'x' })
    expect(setTaskBox('  12) [x] a', false)).toEqual({ column: 7, insert: ' ' })
    expect(setTaskBox('> > * [X]', false)).toEqual({ column: 7, insert: ' ' })
  })

  it('changes nothing when the box already says so, or there is none', () => {
    expect(setTaskBox('- [x] a', true)).toBeUndefined()
    expect(setTaskBox('- [ ]a', true)).toBeUndefined()
    expect(setTaskBox('[ ] a', true)).toBeUndefined()
    expect(setTaskBox('-[ ] a', true)).toBeUndefined()
  })
})
