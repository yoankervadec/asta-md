import { describe, expect, it } from 'vitest'
import { setSettingsValue } from './parseSettingsText'

describe('setSettingsValue', () => {
  it('adds a key and keeps comments', () => {
    const text = '// Asta settings.\n{\n  // "editor.wordWrap": "on"\n  "window.opacity": 0.9\n}\n'
    expect(setSettingsValue(text, 'editor.fontSize', 16)).toBe(
      '// Asta settings.\n{\n  // "editor.wordWrap": "on"\n  "window.opacity": 0.9,\n  "editor.fontSize": 16\n}\n'
    )
  })

  it('changes a key in place', () => {
    expect(setSettingsValue('{\n  "editor.fontSize": 14 // mine\n}\n', 'editor.fontSize', 18)).toBe(
      '{\n  "editor.fontSize": 18 // mine\n}\n'
    )
  })

  it('removes a key with undefined', () => {
    expect(
      setSettingsValue('{\n  "a": 1,\n  "editor.fontSize": 18\n}\n', 'editor.fontSize', undefined)
    ).toBe('{\n  "a": 1\n}\n')
  })

  it('starts an empty file as an object', () => {
    expect(setSettingsValue('', 'editor.fontSize', 16)).toBe('{\n  "editor.fontSize": 16\n}\n')
  })

  it('leaves a broken or non-object file alone', () => {
    expect(setSettingsValue('{ "a": ', 'editor.fontSize', 16)).toBeUndefined()
    expect(setSettingsValue('[1, 2]', 'editor.fontSize', 16)).toBeUndefined()
  })
})
