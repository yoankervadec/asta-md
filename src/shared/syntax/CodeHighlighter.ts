import { LanguageDescription } from '@codemirror/language'
import { highlightCode, type Highlighter } from '@lezer/highlight'
import { Emitter } from '../events/Emitter'

/** Highlighted blocks kept, so that unchanged code is not parsed again on each render. */
const CACHE_SIZE = 200

/**
 * Turns a fenced code block into HTML whose tokens carry the editor's classes
 * (tokenClasses.ts), with the same parsers the editor uses for code blocks: a
 * language looks the same in the editor and in the preview, and one stylesheet
 * colours both.
 *
 * Parsers load on demand (@codemirror/language-data splits them out), and
 * rendering cannot wait: a block in a language not loaded yet comes back
 * `undefined` (plain text), its parser starts loading, and `onDidLoad` fires
 * once it is there, for the caller to render again.
 */
export class CodeHighlighter {
  private readonly didLoad = new Emitter<void>()
  /** Fires when a parser has loaded: blocks in its language can now be highlighted. */
  readonly onDidLoad = this.didLoad.event
  /** Parsers asked for, loaded or not, each settled once it is done either way. */
  private readonly loading = new Map<LanguageDescription, Promise<void>>()
  /** Least recently used first (a Map keeps insertion order). */
  private readonly cache = new Map<string, string>()

  constructor(
    private readonly languages: readonly LanguageDescription[],
    private readonly highlighter: Highlighter
  ) {}

  /**
   * The code as HTML (escaped text and `<span class>` tokens, no `<pre>`), or
   * undefined when its language is unknown or still loading.
   */
  highlight(code: string, languageName: string): string | undefined {
    if (!languageName) return undefined
    const language = LanguageDescription.matchLanguageName(this.languages, languageName, true)
    if (!language) return undefined
    if (!language.support) {
      this.load(language)
      return undefined
    }
    const key = `${language.name}\n${code}`
    const cached = this.cache.get(key)
    if (cached !== undefined) {
      this.cache.delete(key)
      this.cache.set(key, cached)
      return cached
    }
    const html = toHtml(code, language, this.highlighter)
    this.cache.set(key, html)
    if (this.cache.size > CACHE_SIZE) this.cache.delete(this.cache.keys().next().value!)
    return html
  }

  /**
   * Settles once every parser asked for so far has loaded (or failed to): the
   * next render then shows every block it can coloured. For an export, which
   * cannot show code plain for a moment.
   */
  async whenLoaded(): Promise<void> {
    await Promise.all(this.loading.values())
  }

  private load(language: LanguageDescription): void {
    if (this.loading.has(language)) return
    this.loading.set(
      language,
      language.load().then(
        () => this.didLoad.fire(),
        // A parser that fails to load leaves its blocks plain; no retry.
        () => undefined
      )
    )
  }
}

function toHtml(code: string, language: LanguageDescription, highlighter: Highlighter): string {
  const tree = language.support!.language.parser.parse(code)
  let html = ''
  highlightCode(
    code,
    tree,
    highlighter,
    (text, classes) => {
      html += classes ? `<span class="${classes}">${escapeHtml(text)}</span>` : escapeHtml(text)
    },
    () => (html += '\n')
  )
  return html
}

/** Text between tags: only & and < need escaping (> too, for readers of the HTML). */
function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))
}
