import { describe, expect, it } from 'vitest'
import { FONT_SIZE, stepFontSize, uiScale } from './fontSize'
import { DEFAULT_SETTINGS } from './schema'

describe('stepFontSize', () => {
  it('steps by one pixel', () => {
    expect(stepFontSize(14, 1)).toBe(15)
    expect(stepFontSize(14, -1)).toBe(13)
  })

  it('lands on whole pixels from a fractional size', () => {
    expect(stepFontSize(13.5, 1)).toBe(15)
    expect(stepFontSize(13.4, -1)).toBe(12)
  })

  it('stays within the allowed range', () => {
    expect(stepFontSize(FONT_SIZE.max, 1)).toBe(FONT_SIZE.max)
    expect(stepFontSize(FONT_SIZE.min, -1)).toBe(FONT_SIZE.min)
  })
})

describe('uiScale', () => {
  it('is 1 at the default size, the setting default', () => {
    expect(DEFAULT_SETTINGS['editor.fontSize']).toBe(FONT_SIZE.default)
    expect(uiScale(FONT_SIZE.default)).toBe(1)
    expect(uiScale(21)).toBe(1.5)
  })
})
