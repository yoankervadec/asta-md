import MarkdownIt, { type Env, type Token } from 'markdown-it'
import type { MarkdownRenderer } from '../components/ComponentExpander'
import type { LineRange, SourceLines } from '../components/MappedText'
import { CLOSING_MARKER, openingMarker } from './sourceMarkers'

export interface MarkdownItRendererOptions {
  /**
   * Surround each block with the document lines it comes from (see
   * sourceMarkers.ts), when the caller says where its lines come from. The
   * preview needs them to follow the editor's scrolling.
   */
  readonly sourceMarkers?: boolean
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
    typographer: false
  })
  private readonly sourceMarkers: boolean

  constructor(options: MarkdownItRendererOptions = {}) {
    this.sourceMarkers = options.sourceMarkers ?? false
    // markdown-it drops links to file: URLs by default; images on disk are part of
    // a note, and the page resolves them (DocumentResources). Script URLs stay out.
    const validateLink = this.markdownIt.validateLink.bind(this.markdownIt)
    this.markdownIt.validateLink = (url) => /^file:/i.test(url.trim()) || validateLink(url)
  }

  render(markdown: string, lines?: SourceLines): string {
    if (!this.sourceMarkers || !lines) return this.markdownIt.render(markdown)
    const env: Env = {}
    return this.renderMarked(this.markdownIt.parse(markdown, env), env, lines)
  }

  /**
   * markdown-it's own render loop (Renderer.render), with each block that has a
   * line map surrounded by markers naming its document lines. Hidden blocks (the
   * paragraphs of a tight list) render nothing and get none: their item has them.
   */
  private renderMarked(tokens: Token[], env: Env, lines: SourceLines): string {
    const renderer = this.markdownIt.renderer
    const options = this.markdownIt.options
    /** The lines of each block opened and not yet closed; undefined: no markers. */
    const open: (LineRange | undefined)[] = []
    let result = ''
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      const rule = renderer.rules[token.type]
      if (token.type === 'inline') {
        result += renderer.renderInline(token.children ?? [], options, env)
        continue
      }
      const html = rule
        ? rule(tokens, i, options, env, renderer)
        : renderer.renderToken(tokens, i, options)
      const range =
        token.block && !token.hidden && token.map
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
