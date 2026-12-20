import { describe, expect, it } from 'vitest'
import { isValidEnvironmentName } from './environments'

describe('isValidEnvironmentName', () => {
  it('accepts plain names', () => {
    for (const name of ['lecture', 'Journal', 'week-3', 'my notes', 'cours_été']) {
      expect(isValidEnvironmentName(name)).toBe(true)
    }
  })

  it('rejects anything that could escape or confuse a folder name', () => {
    for (const name of ['', '.', '..', '../x', 'a/b', 'a\\b', '.hidden', ' padded', 'x:y']) {
      expect(isValidEnvironmentName(name)).toBe(false)
    }
  })
})
