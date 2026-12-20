import { describe, expect, it } from 'vitest'
import { languageForPath } from './documentLanguage'

describe('languageForPath', () => {
  it('reads the language from the extension, in any case', () => {
    expect(languageForPath('/Users/me/settings.json')).toBe('json')
    expect(languageForPath('/a/b/config.JSONC')).toBe('json')
    expect(languageForPath('/a/editor.css')).toBe('css')
    expect(languageForPath('C:\\Users\\me\\preview.css')).toBe('css')
  })

  it('treats everything else as Markdown', () => {
    expect(languageForPath('/a/notes.md')).toBe('markdown')
    expect(languageForPath('/a/notes.txt')).toBe('markdown')
    expect(languageForPath('/a/README')).toBe('markdown')
    expect(languageForPath(null)).toBe('markdown')
  })

  it('reads a dot file by its extension only', () => {
    expect(languageForPath('/a/.asta.json')).toBe('json')
    expect(languageForPath('/a/.json')).toBe('markdown')
    expect(languageForPath('/a.json/notes')).toBe('markdown')
  })
})
