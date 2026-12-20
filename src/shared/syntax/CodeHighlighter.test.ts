import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { describe, expect, it } from 'vitest'
import { CodeHighlighter } from './CodeHighlighter'
import { tokenClasses } from './tokenClasses'

/** A highlighter, JavaScript's parser loaded (parsers stay loaded once they are). */
async function loaded(): Promise<CodeHighlighter> {
  await LanguageDescription.matchLanguageName(languages, 'javascript')!.load()
  return new CodeHighlighter(languages, tokenClasses)
}

describe('CodeHighlighter', () => {
  it('leaves code without a language, or in an unknown one, plain', () => {
    const highlighter = new CodeHighlighter(languages, tokenClasses)
    expect(highlighter.highlight('let a = 1', '')).toBeUndefined()
    expect(highlighter.highlight('let a = 1', 'no-such-language')).toBeUndefined()
  })

  it("loads a language's parser on first sight, then says so", async () => {
    const highlighter = new CodeHighlighter(languages, tokenClasses)
    const didLoad = new Promise<void>((resolve) => highlighter.onDidLoad(resolve))
    expect(highlighter.highlight('def f(): pass', 'python')).toBeUndefined()
    await highlighter.whenLoaded()
    await didLoad
    expect(highlighter.highlight('def f(): pass', 'python')).toContain(
      '<span class="tok-keyword">def</span>'
    )
  })

  it('colours code with the editor classes', async () => {
    const html = (await loaded()).highlight('const a = "x" // note\n', 'javascript')
    expect(html).toBe(
      '<span class="tok-keyword">const</span> <span class="tok-variable">a</span> ' +
        '<span class="tok-operator">=</span> <span class="tok-string">"x"</span> ' +
        '<span class="tok-comment">// note</span>\n'
    )
  })

  it('escapes the code', async () => {
    const html = (await loaded()).highlight('a < b && c', 'js')
    expect(html).not.toMatch(/<(?!\/?span)/)
    expect(html).toContain('&lt;')
    expect(html).toContain('&amp;&amp;')
  })
})
