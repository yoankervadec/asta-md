import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './schema'
import { SettingsResolver } from './SettingsResolver'

describe('SettingsResolver', () => {
  const resolver = new SettingsResolver()

  it('returns the defaults for an empty file', () => {
    expect(resolver.resolve(undefined).settings).toEqual(DEFAULT_SETTINGS)
    expect(resolver.resolve({}).problems).toEqual([])
  })

  it('applies valid values', () => {
    const { settings, problems } = resolver.resolve({ 'window.pinnedOpacity': 0.7 })
    expect(settings['window.pinnedOpacity']).toBe(0.7)
    expect(settings['window.opacity']).toBe(DEFAULT_SETTINGS['window.opacity'])
    expect(problems).toEqual([])
  })

  it('falls back to the default for an invalid value, keeping the others', () => {
    const { settings, problems } = resolver.resolve({
      'window.pinnedOpacity': 5,
      'editor.fontSize': 18
    })
    expect(settings['window.pinnedOpacity']).toBe(DEFAULT_SETTINGS['window.pinnedOpacity'])
    expect(settings['editor.fontSize']).toBe(18)
    expect(problems.map((p) => p.key)).toEqual(['window.pinnedOpacity'])
  })

  it('reports unknown keys', () => {
    const { problems } = resolver.resolve({ 'window.opactiy': 0.5 })
    expect(problems).toEqual([{ key: 'window.opactiy', message: 'Unknown setting.' }])
  })

  it('rejects a non-object file', () => {
    const { settings, problems } = resolver.resolve([1, 2])
    expect(settings).toEqual(DEFAULT_SETTINGS)
    expect(problems).toHaveLength(1)
  })

  it('layers on top of a base (for environments later)', () => {
    const base = resolver.resolve({ 'editor.fontSize': 20 }).settings
    const layered = resolver.resolve({ 'window.opacity': 0.5 }, base)
    expect(layered.settings['editor.fontSize']).toBe(20)
    expect(layered.settings['window.opacity']).toBe(0.5)
  })
})
