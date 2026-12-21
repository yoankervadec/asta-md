/*
 * Diagrams in the preview: a fence in a diagram language renders as a
 * placeholder, which the page draws once the renderer for that language has
 * loaded (renderer/src/preview/DiagramRenderer.ts):
 *
 *   <div class="asta-diagram" data-diagram="mermaid"><pre><code>graph TD; A-->B</code></pre></div>
 *
 * Until it is drawn (or if it cannot be), the diagram shows as its source.
 * Drawn, its content is the picture (an SVG) and `data-drawn` is set.
 */

export const DIAGRAM_CLASS = 'asta-diagram'

/** The fence languages drawn as diagrams. */
const DIAGRAM_LANGUAGES = new Set(['mermaid'])

export function isDiagramLanguage(language: string): boolean {
  return DIAGRAM_LANGUAGES.has(language.toLowerCase())
}

/** The placeholder of a diagram, its source shown until it is drawn. */
export function diagramPlaceholder(language: string, source: string): string {
  return (
    `<div class="${DIAGRAM_CLASS}" data-diagram="${escapeHtml(language.toLowerCase())}">` +
    `<pre><code>${escapeHtml(source)}</code></pre></div>\n`
  )
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'
  )
}
