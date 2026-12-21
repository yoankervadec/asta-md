import type { PageExportOptions } from '@shared/ipc/contract'

/** The parts of a CSSRule read here, so that tests can give plain objects. */
export interface CssRuleLike {
  readonly cssText: string
  /** Grouping rules (@layer, @media, @supports, nested style rules): the rules inside. */
  readonly cssRules?: ArrayLike<CssRuleLike>
  /** @media and @supports: the condition. */
  readonly conditionText?: string
  /** Style rules: their own declarations (a nested rule's cssText includes its children). */
  readonly style?: { readonly cssText: string }
}

const DARK = /prefers-color-scheme\s*:\s*dark/

/**
 * Stylesheets as one text, in the order given. With `lightOnly`, every
 * `@media (prefers-color-scheme: dark)` block is left out, wherever it is (in
 * a layer, in another rule): the page keeps its light colours whatever the
 * system's, as paper needs.
 */
export function stylesText(
  sheets: readonly ArrayLike<CssRuleLike>[],
  options: PageExportOptions
): string {
  const lightOnly = options.colorScheme === 'light'
  return sheets
    .map((rules) => rulesText(rules, lightOnly))
    .filter((text) => text !== '')
    .join('\n\n')
}

function rulesText(rules: ArrayLike<CssRuleLike>, lightOnly: boolean): string {
  return Array.from(rules, (rule) => ruleText(rule, lightOnly))
    .filter((text) => text !== '')
    .join('\n')
}

function ruleText(rule: CssRuleLike, lightOnly: boolean): string {
  if (!lightOnly) return rule.cssText
  if (rule.conditionText !== undefined && rule.cssText.startsWith('@media')) {
    if (DARK.test(rule.conditionText)) return ''
  }
  // Rebuilt only when something inside goes: cssText is the browser's own otherwise.
  if (!rule.cssRules || !containsDark(rule)) return rule.cssText
  const prelude = rule.cssText.slice(0, rule.cssText.indexOf('{')).trim()
  const declarations = rule.style?.cssText ? `${rule.style.cssText}\n` : ''
  return `${prelude} {\n${declarations}${rulesText(rule.cssRules, true)}\n}`
}

function containsDark(rule: CssRuleLike): boolean {
  return Array.from(rule.cssRules ?? []).some(
    (inner) =>
      (inner.conditionText !== undefined && DARK.test(inner.conditionText)) || containsDark(inner)
  )
}

export interface StandalonePageParts {
  readonly title: string
  /** The document's environment, for `[data-environment]` rules; null: none. */
  readonly environment: string | null
  /** workbench.accentColor, for `[data-accent]` rules (links); undefined: the default. */
  readonly accent?: string
  /** Every stylesheet of the preview, as text (stylesText). */
  readonly css: string
  /** The rendered document: the preview's content, its local images embedded. */
  readonly body: string
  readonly options: PageExportOptions
}

/**
 * A page that stands alone: the preview's look (its stylesheets, components'
 * and the user's included) around the rendered document, in the elements the
 * stylesheets expect. `preview-export` on the root lets the document flow
 * (preview.css). Like the preview, it runs no script, whatever the document's
 * HTML holds.
 */
export function standalonePage(parts: StandalonePageParts): string {
  const environment = parts.environment
    ? ` data-environment="${escapeHtml(parts.environment)}"`
    : ''
  const accent = parts.accent ? ` data-accent="${escapeHtml(parts.accent)}"` : ''
  const colorScheme = parts.options.colorScheme === 'light' ? 'light' : 'light dark'
  return `<!doctype html>
<html class="preview-export"${environment}${accent}>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="${colorScheme}" />
    <meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; base-uri 'none'" />
    <title>${escapeHtml(parts.title)}</title>
    <style>
${parts.css}
    </style>
  </head>
  <body>
    <div id="root">
      <div class="preview-window">
        <main class="preview-window__scroller">
          <article class="preview-content">
${parts.body}
          </article>
        </main>
      </div>
    </div>
  </body>
</html>
`
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'
  )
}
