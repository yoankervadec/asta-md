import { describe, expect, it } from 'vitest'
import {
  checkSettingsText,
  isInComment,
  isSettingsFilePath,
  settingsCompletion,
  settingsHover
} from './settingsDocument'

/** `|` marks the position. */
function at(marked: string): [string, number] {
  return [marked.replace('|', ''), marked.indexOf('|')]
}

function complete(marked: string): ReturnType<typeof settingsCompletion> {
  return settingsCompletion(...at(marked))
}

describe('isSettingsFilePath', () => {
  const data = '/Users/me/Library/Application Support/Asta'
  it('knows the global and environment settings files', () => {
    expect(isSettingsFilePath(`${data}/settings.json`, data)).toBe(true)
    expect(isSettingsFilePath(`${data}/environments/lecture/settings.json`, data)).toBe(true)
    expect(isSettingsFilePath('C:\\Asta\\settings.json', 'C:\\Asta')).toBe(true)
  })

  it('leaves other JSON files alone', () => {
    expect(isSettingsFilePath('/project/.vscode/settings.json', data)).toBe(false)
    expect(isSettingsFilePath(`${data}/state.json`, data)).toBe(false)
    expect(isSettingsFilePath(`${data}/environments/settings.json`, data)).toBe(false)
    expect(isSettingsFilePath(null, data)).toBe(false)
  })
})

describe('settingsCompletion', () => {
  it('offers setting names where a key goes, with their default', () => {
    const result = complete('{\n  "editor.wo|\n}')!
    const wrap = result.options.find((o) => o.info.key === 'editor.wordWrap')!
    expect(wrap.insert).toBe('"editor.wordWrap": "off",')
    expect(wrap.insert.slice(...wrap.select)).toBe('"off"')
    expect([result.from, result.to]).toEqual([4, 14])
  })

  it('works without a quote typed', () => {
    const result = complete('{\n  edi|\n}')!
    expect(result.from).toBe(4)
    expect(result.options[0].label).toBe('window.opacity')
    expect(complete('{\n  "|"\n}')!.options[0].label).toBe('"window.opacity"')
    expect(result.options.length).toBeGreaterThan(10)
  })

  it('leaves out settings already set, and adds no second comma', () => {
    const result = complete('{\n  "editor.fontSize": 16,\n  "|",\n}')!
    expect(result.options.map((o) => o.info.key)).not.toContain('editor.fontSize')
    expect(result.options[0].insert.endsWith(',')).toBe(false)
  })

  it('only renames the key of a written setting', () => {
    const result = complete('{\n  "editor.wo|": "on"\n}')!
    expect(result.options.find((o) => o.info.key === 'editor.wordWrap')!.insert).toBe(
      '"editor.wordWrap"'
    )
  })

  it('offers the values of a setting after its colon', () => {
    expect(complete('{\n  "editor.wordWrap": |\n}')!.options.map((o) => o.insert)).toEqual([
      '"off"',
      '"on"'
    ])
    expect(complete('{\n  "editor.foldFrontMatter": t|\n}')!.options.map((o) => o.insert)).toEqual([
      'true',
      'false'
    ])
    const replace = complete('{\n  "editor.wordWrap": "of|f"\n}')!
    expect([replace.from, replace.to]).toEqual([23, 28])
  })

  it('offers nothing in comments or for unknown settings', () => {
    expect(complete('{\n  // "edi|\n}')).toBeNull()
    expect(complete('{\n  "nope": |\n}')).toBeNull()
  })
})

describe('settingsHover', () => {
  it('describes the setting under the key or value', () => {
    const [text, pos] = at('{\n  "editor.word|Wrap": "on"\n}')
    expect(settingsHover(text, pos)!.info.key).toBe('editor.wordWrap')
    expect(settingsHover(text, text.indexOf('"on"') + 1)!.info.key).toBe('editor.wordWrap')
    expect(settingsHover('{\n  "nope": 1\n}', 6)).toBeNull()
  })
})

describe('checkSettingsText', () => {
  it('finds nothing wrong in a valid file', () => {
    expect(checkSettingsText('// hi\n{\n  "editor.fontSize": 16,\n}\n')).toEqual([])
  })

  it('reports unknown settings, with a guess', () => {
    const text = '{\n  "fontSize": 16\n}'
    expect(checkSettingsText(text)).toEqual([
      {
        from: 4,
        to: 14,
        severity: 'warning',
        message: 'Unknown setting. Did you mean "editor.fontSize"?'
      }
    ])
  })

  it('reports invalid values on the value', () => {
    const text = '{\n  "window.opacity": 5\n}'
    const [problem] = checkSettingsText(text)
    expect(text.slice(problem.from, problem.to)).toBe('5')
    expect(problem.severity).toBe('error')
    expect(problem.message).toContain('The default (1) applies.')
  })

  it('reports syntax errors and settings set twice', () => {
    expect(
      checkSettingsText('{\n  "editor.fontSize": 16\n  "editor.wordWrap": "on"\n}')[0].message
    ).toBe('Comma expected.')
    const twice = checkSettingsText('{ "editor.fontSize": 16, "editor.fontSize": 18 }')
    expect(twice.map((p) => p.message)).toEqual(['Set again below, which wins.'])
  })
})

describe('isInComment', () => {
  it('knows line and block comments', () => {
    expect(isInComment(...at('{\n  // a|b\n}'))).toBe(true)
    expect(isInComment(...at('{\n  // ab|\n}'))).toBe(true)
    expect(isInComment(...at('{ /* a|b */ }'))).toBe(true)
    expect(isInComment(...at('{\n  "a|": 1\n}'))).toBe(false)
  })
})
