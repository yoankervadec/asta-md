import MarkdownIt from 'markdown-it'
import type { MarkdownRenderer } from '../components/ComponentExpander'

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

  constructor() {
    // markdown-it drops links to file: URLs by default; images on disk are part of
    // a note, and the page resolves them (DocumentResources). Script URLs stay out.
    const validateLink = this.markdownIt.validateLink.bind(this.markdownIt)
    this.markdownIt.validateLink = (url) => /^file:/i.test(url.trim()) || validateLink(url)
  }

  render(markdown: string): string {
    return this.markdownIt.render(markdown)
  }
}
