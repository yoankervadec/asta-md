import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/settings/schema'
import { SETTING_KEYS } from '@shared/settings/settingInfo'
import { parseSettingsText } from './parseSettingsText'
import { addMissingSettings, settingsTemplate, writeSetting } from './settingsFileText'

function parse(text: string): Record<string, unknown> {
  const { raw, problems } = parseSettingsText(text)
  expect(problems).toEqual([])
  return raw as Record<string, unknown>
}

/** Every setting key mentioned in the text, in order. */
function mentioned(text: string): string[] {
  return [...text.matchAll(/"([\w.]+)"\s*:/g)].map((m) => m[1])
}

describe('settingsTemplate', () => {
  const template = settingsTemplate()

  it('lists every setting, in order, commented out with its default', () => {
    expect(mentioned(template)).toEqual(SETTING_KEYS)
    expect(parse(template)).toEqual({})
    expect(template).toContain('  // "editor.wordWrap": "off",')
    expect(template).toContain(`  // "editor.fontSize": ${DEFAULT_SETTINGS['editor.fontSize']},`)
  })

  it('puts the description above each setting, in sections', () => {
    expect(template).toContain(
      '  // Wrap long lines at the window edge. Toggle per window with Option+Z.\n' +
        '  // "editor.wordWrap": "off",'
    )
    expect(template).toContain('  // ---- The editor ----')
  })

  it('has nothing missing', () => {
    expect(addMissingSettings(template)).toBeUndefined()
  })

  it('stays valid with any line uncommented', () => {
    for (const key of SETTING_KEYS) {
      const text = template.replace(`// "${key}"`, `"${key}"`)
      expect(parse(text)).toEqual({ [key]: DEFAULT_SETTINGS[key] })
    }
  })
})

describe('addMissingSettings', () => {
  it('fills an old file, keeping its values and comments', () => {
    const old = '// Mine.\n{\n  // "editor.fontSize": 14,\n  "editor.wordWrap": "on"\n}\n'
    const filled = addMissingSettings(old)!
    expect(mentioned(filled)).toEqual(expect.arrayContaining(SETTING_KEYS as string[]))
    expect(mentioned(filled)).toHaveLength(SETTING_KEYS.length)
    expect(parse(filled)).toEqual({ 'editor.wordWrap': 'on' })
    expect(filled.startsWith('// Mine.\n{\n')).toBe(true)
    // A comma after the last value, so uncommenting what follows stays valid.
    expect(filled).toContain('"editor.wordWrap": "on",')
    expect(addMissingSettings(filled)).toBeUndefined()
  })

  it('adds a new setting after the one before it', () => {
    const template = settingsTemplate()
    const block = template.match(/\n\n( {2}\/\/ [^\n]*\n)*? {2}\/\/ "editor.lineHeight"[^\n]*/)![0]
    const without = template.replace(block, '')
    expect(mentioned(without)).not.toContain('editor.lineHeight')
    expect(addMissingSettings(without)).toBe(template)
  })

  it('adds the first setting of a section before the next one', () => {
    const template = settingsTemplate()
    const first = SETTING_KEYS[0]
    const block = template.match(
      new RegExp(`( {2}// [^\\n]*\\n)*? {2}// "${first}"[^\\n]*\\n\\n`)
    )![0]
    const without = template.replace(block, '')
    expect(addMissingSettings(without)).toBe(template)
  })

  it('turns the short list of earlier versions into the full one', () => {
    const old =
      '// Asta settings.\n// Add only the values you want to change.\n{\n' +
      '  // "window.pinnedOpacity": 0.9,\n  // "editor.fontSize": 14\n}\n'
    expect(addMissingSettings(old)).toBe(settingsTemplate())
  })

  it('puts a blank line around what it adds', () => {
    const filled = addMissingSettings(
      '{\n  "editor.fontSize": 14,\n  "editor.wordWrap": "on"\n}\n'
    )!
    expect(filled).not.toMatch(/,\n {2}\/\/ [A-Z]/)
    expect(filled).toContain('"editor.fontSize": 14,\n\n  // Editor line height')
    expect(filled).toContain('  // ---- The workbench ----\n\n')
  })

  it('splits a closing brace that shares its line', () => {
    const filled = addMissingSettings('{ "editor.fontSize": 14 }')!
    expect(parse(filled)).toEqual({ 'editor.fontSize': 14 })
    expect(mentioned(filled)).toHaveLength(SETTING_KEYS.length)
    expect(filled.endsWith('\n}')).toBe(true)
  })

  it('works on an empty object', () => {
    const filled = addMissingSettings('{}\n')!
    expect(mentioned(filled)).toEqual(SETTING_KEYS)
    expect(parse(filled)).toEqual({})
  })

  it('leaves a broken file alone', () => {
    expect(addMissingSettings('{ "a": ')).toBeUndefined()
    expect(addMissingSettings('[]')).toBeUndefined()
  })
})

describe('writeSetting', () => {
  const template = settingsTemplate()

  it('uncomments a commented-out setting in place', () => {
    const text = writeSetting(template, 'editor.fontSize', 18)!
    expect(text).toContain('\n  "editor.fontSize": 18,\n')
    expect(mentioned(text)).toEqual(SETTING_KEYS)
    expect(parse(text)).toEqual({ 'editor.fontSize': 18 })
  })

  it('changes a set value in place', () => {
    const once = writeSetting(template, 'editor.fontSize', 18)!
    const twice = writeSetting(once, 'editor.fontSize', 20)!
    expect(parse(twice)).toEqual({ 'editor.fontSize': 20 })
    expect(mentioned(twice)).toEqual(SETTING_KEYS)
  })

  it('comments a setting out again to go back to its default', () => {
    const set = writeSetting(template, 'editor.fontSize', 18)!
    expect(writeSetting(set, 'editor.fontSize', undefined)).toBe(template)
    expect(writeSetting(template, 'editor.fontSize', undefined)).toBe(template)
  })

  it('adds a setting the file does not list', () => {
    expect(parse(writeSetting('{}', 'editor.fontSize', 18)!)).toEqual({ 'editor.fontSize': 18 })
  })
})
