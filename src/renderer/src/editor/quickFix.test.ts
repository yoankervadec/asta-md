import { setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { quickFixesAt } from './quickFix'

const doc = 'one <Missing /> two <Other />'

function stateWith(diagnostics: Diagnostic[]): EditorState {
  const state = EditorState.create({ doc })
  return state.update(setDiagnostics(state, diagnostics)).state
}

function diagnostic(word: string, ...actions: string[]): Diagnostic {
  const from = doc.indexOf(word)
  return {
    from,
    to: from + word.length,
    severity: 'warning',
    message: word,
    actions: actions.map((name) => ({ name, apply: () => undefined }))
  }
}

describe('quickFixesAt', () => {
  const state = stateWith([
    diagnostic('Missing', 'Create <Missing>'),
    diagnostic('Other', 'Create <Other>', 'Ignore'),
    diagnostic('two')
  ])
  const fixesAt = (pos: number): string[] => quickFixesAt(state, pos).map((f) => f.action.name)

  it('offers the fixes of the diagnostic under the cursor, its ends included', () => {
    const from = doc.indexOf('Missing')
    expect(fixesAt(from + 3)).toEqual(['Create <Missing>'])
    expect(fixesAt(from)).toEqual(['Create <Missing>'])
    expect(fixesAt(from + 'Missing'.length)).toEqual(['Create <Missing>'])
    expect(fixesAt(doc.indexOf('Other') + 1)).toEqual(['Create <Other>', 'Ignore'])
  })

  it('offers nothing elsewhere, or for a diagnostic without fixes', () => {
    expect(fixesAt(1)).toEqual([])
    expect(fixesAt(doc.indexOf('two') + 1)).toEqual([])
  })

  it('gives the range of the diagnostic the fix belongs to', () => {
    const [fix] = quickFixesAt(state, doc.indexOf('Missing'))
    expect(doc.slice(fix.from, fix.to)).toBe('Missing')
  })
})
