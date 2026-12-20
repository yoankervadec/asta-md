import { describe, expect, it } from 'vitest'
import { shouldRestore } from './WindowSession'

const minute = 60_000
const quit = 1_000_000_000

describe('shouldRestore', () => {
  it('restores within the time allowed', () => {
    expect(shouldRestore(quit, quit + 59 * minute, 60)).toBe(true)
  })

  it('does not restore once it has passed', () => {
    expect(shouldRestore(quit, quit + 60 * minute, 60)).toBe(false)
  })

  it('never restores with 0 minutes, without a quit time, or with a clock gone back', () => {
    expect(shouldRestore(quit, quit + 1, 0)).toBe(false)
    expect(shouldRestore(null, quit, 60)).toBe(false)
    expect(shouldRestore(quit, quit - minute, 60)).toBe(false)
  })
})
