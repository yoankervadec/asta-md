import markdownItKatex from '@vscode/markdown-it-katex'
import katex from 'katex'
import MarkdownIt, { type Env, type Token } from 'markdown-it'
import markdownItFootnote from 'markdown-it-footnote'
import type { MarkdownRenderer } from '../components/ComponentExpander'
import type { LineRange, SourceLines } from '../components/MappedText'
import { HeadingSlugger } from '../markdown/headingSlug'
import { diagramPlaceholder, isDiagramLanguage } from './diagrams'
import { CLOSING_MARKER, openingMarker } from './sourceMarkers'
import { taskLists } from './taskLists'

export interface MarkdownItRendererOptions {
  /**
   * Surround each block with the document lines it comes from (see
   * sourceMarkers.ts), when the caller says where its lines come from. The
   * preview needs them to follow the editor's scrolling.
   */
  readonly sourceMarkers?: boolean
  /**
   * Give each heading an id, as GitHub does (headingSlug.ts), so that
   * `[link](#a-heading)` can find it. A heading written with an id keeps it.
   */
  readonly headingIds?: boolean
  /**
   * Highlights a fenced code block: its HTML (no `<pre>`), or undefined to show
   * it as plain text. `language` is the first word of the fence's info string.
   */
  readonly highlight?: (code: string, language: string) => string | undefined
  /**
   * Render `$...$` and `$$...$$` as math, with KaTeX: 'html' for a page with
   * KaTeX's stylesheet (MathML beside it, for screen readers), 'mathml' for
   * one without (rich text copied: MathML alone needs no stylesheet). Absent:
   * dollars are text.
   */
  readonly math?: 'html' | 'mathml'
  /**
   * Leave diagram fences (```` ```mermaid ````) as placeholders for the page to
   * draw (diagrams.ts); without, they are code blocks.
   */
  readonly diagrams?: boolean
}

/**
 * The preview's Markdown renderer: markdown-it, set up for notes.
 *
 * Raw HTML is let through, because components and hand-written HTML are part of
 * a document. That is safe only because the page showing the result runs no
 * script (see the Content-Security-Policy in preview.html).
 *
 * This is an adapter: the rest of the app knows only `MarkdownRenderer`, so the
 * library can be configured (plugins: footnotes, math...) or swapped here alone.
 */
export class MarkdownItRenderer implements MarkdownRenderer {
  private readonly markdownIt = new MarkdownIt({
    html: true,
    // Bare URLs become links, as GitHub does.
    linkify: true,
    // Keep the text as typed: no smart quotes or dashes the editor does not show.
    typographer: false,
    // markdown-it escapes the code itself when this returns ''.
    highlight: (code, language) => this.highlightCode?.(code, language) ?? ''
  })
  private readonly sourceMarkers: boolean
  private readonly headingIds: boolean
  private readonly highlightCode: MarkdownItRendererOptions['highlight']

  constructor(options: MarkdownItRendererOptions = {}) {
    this.sourceMarkers = options.sourceMarkers ?? false
    this.headingIds = options.headingIds ?? false
    this.highlightCode = options.highlight
    // "- [ ] to do" and "- [x] done" as checkboxes, as on GitHub.
    this.markdownIt.use(taskLists)
    // "Text[^1]" and "[^1]: A note.", listed at the end of the page.
    this.markdownIt.use(markdownItFootnote)
    if (options.math) {
      this.markdownIt.use(markdownItKatex, {
        katex,
        // Passed on to KaTeX. Its errors show in the page, in place of the formula.
        output: options.math === 'html' ? 'htmlAndMathml' : 'mathml',
        throwOnError: false
      } as Parameters<typeof markdownItKatex>[1])
    }
    if (options.diagrams) this.renderDiagramFences()
    // markdown-it drops links to file: URLs by default; images on disk are part of
    // a note, and the page resolves them (DocumentResources). Script URLs stay out.
    const validateLink = this.markdownIt.validateLink.bind(this.markdownIt)
    this.markdownIt.validateLink = (url) => /^file:/i.test(url.trim()) || validateLink(url)
  }

  render(markdown: string, lines?: SourceLines): string {
    const env: Env = {}
    const tokens = this.markdownIt.parse(markdown, env)
    if (this.headingIds) addHeadingIds(tokens)
    if (this.sourceMarkers && lines) return this.renderMarked(tokens, env, lines)
    return this.markdownIt.renderer.render(tokens, this.markdownIt.options, env)
  }

  /** Diagram fences as placeholders; other fences as before. */
  private renderDiagramFences(): void {
    const rules = this.markdownIt.renderer.rules
    const fence = rules.fence!
    rules.fence = (tokens, i, options, env, renderer) => {
      const language = tokens[i].info.trim().split(/\s+/)[0]
      if (!isDiagramLanguage(language)) return fence(tokens, i, options, env, renderer)
      return diagramPlaceholder(language, tokens[i].content)
    }
  }

  /**
   * markdown-it's own render loop (Renderer.render), with each block that has a
   * line map surrounded by markers naming its document lines. Hidden blocks (the
   * paragraphs of a tight list) render nothing and get none: their item has them.
   *
   * Footnotes get none either: they are listed at the end of the page, wherever
   * they are written, and the scroll sync needs blocks in the order of the text.
   */
  private renderMarked(tokens: Token[], env: Env, lines: SourceLines): string {
    const renderer = this.markdownIt.renderer
    const options = this.markdownIt.options
    /** The lines of each block opened and not yet closed; undefined: no markers. */
    const open: (LineRange | undefined)[] = []
    let inFootnotes = false
    let result = ''
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      const rule = renderer.rules[token.type]
      if (token.type === 'inline') {
        result += renderer.renderInline(token.children ?? [], options, env)
        continue
      }
      if (token.type === 'footnote_block_open') inFootnotes = true
      if (token.type === 'footnote_block_close') inFootnotes = false
      const html = rule
        ? rule(tokens, i, options, env, renderer)
        : renderer.renderToken(tokens, i, options)
      const range =
        token.block && !token.hidden && token.map && !inFootnotes
          ? lines.range(token.map[0], token.map[1])
          : undefined
      if (token.nesting === 1) {
        open.push(range)
        result += range ? openingMarker(range) + html : html
      } else if (token.nesting === -1) {
        result += open.pop() ? html + CLOSING_MARKER : html
      } else {
        result += range ? openingMarker(range) + html + CLOSING_MARKER : html
      }
    }
    return result
  }
}

/** Each heading's id, from its text (the inline token after its opening). */
function addHeadingIds(tokens: readonly Token[]): void {
  const slugger = new HeadingSlugger()
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (token.type !== 'heading_open' || token.attrGet('id') !== null) continue
    const text = (tokens[i + 1]?.children ?? [])
      .filter((child) => child.type === 'text' || child.type === 'code_inline')
      .map((child) => child.content)
      .join('')
    const slug = slugger.slug(text)
    if (slug) token.attrSet('id', slug)
  }
}
