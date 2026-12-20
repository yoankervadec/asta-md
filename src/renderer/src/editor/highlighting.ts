import { syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { tagHighlighter, tags as t } from '@lezer/highlight'

/**
 * Gives every highlighted token a stable, documented class name (`tok-heading1`,
 * `tok-link`...). Colours live in CSS (styles/editor-tokens.css), so the user's
 * editor.css can restyle anything without knowing CodeMirror internals.
 *
 * The same classes apply inside fenced code blocks and raw HTML, whatever the
 * language. When a token matches several tags, the most specific one wins.
 *
 * Keep this list in sync with the guide in main/styles/templates.ts.
 */
const tokenClasses = tagHighlighter([
  // Markdown
  { tag: t.heading, class: 'tok-heading' },
  { tag: t.heading1, class: 'tok-heading tok-heading1' },
  { tag: t.heading2, class: 'tok-heading tok-heading2' },
  { tag: t.heading3, class: 'tok-heading tok-heading3' },
  { tag: t.heading4, class: 'tok-heading tok-heading4' },
  { tag: t.heading5, class: 'tok-heading tok-heading5' },
  { tag: t.heading6, class: 'tok-heading tok-heading6' },
  { tag: t.emphasis, class: 'tok-emphasis' },
  { tag: t.strong, class: 'tok-strong' },
  { tag: t.strikethrough, class: 'tok-strikethrough' },
  { tag: t.link, class: 'tok-link' },
  { tag: t.url, class: 'tok-url' },
  { tag: t.labelName, class: 'tok-label' },
  { tag: t.monospace, class: 'tok-code' },
  { tag: t.quote, class: 'tok-quote' },
  { tag: t.list, class: 'tok-list' },
  { tag: t.contentSeparator, class: 'tok-hr' },
  { tag: t.processingInstruction, class: 'tok-mark' },
  { tag: t.escape, class: 'tok-escape' },
  { tag: t.character, class: 'tok-entity' },

  // HTML
  { tag: t.tagName, class: 'tok-tag' },
  { tag: t.attributeName, class: 'tok-attribute' },
  { tag: t.attributeValue, class: 'tok-attribute-value' },
  { tag: t.angleBracket, class: 'tok-bracket' },

  // Code
  { tag: t.comment, class: 'tok-comment' },
  { tag: t.meta, class: 'tok-meta' },
  { tag: t.keyword, class: 'tok-keyword' },
  { tag: [t.string, t.regexp], class: 'tok-string' },
  // CSS units (px, em) belong with their number; colours (#fff) are values.
  { tag: [t.number, t.unit], class: 'tok-number' },
  { tag: [t.bool, t.atom, t.null, t.color], class: 'tok-atom' },
  // CSS's !important.
  { tag: t.modifier, class: 'tok-keyword' },
  { tag: t.variableName, class: 'tok-variable' },
  { tag: t.function(t.variableName), class: 'tok-function' },
  { tag: t.propertyName, class: 'tok-property' },
  { tag: [t.typeName, t.className], class: 'tok-type' },
  { tag: t.operator, class: 'tok-operator' },
  { tag: t.punctuation, class: 'tok-punctuation' },
  { tag: t.invalid, class: 'tok-invalid' }
])

export function highlighting(): Extension {
  return syntaxHighlighting(tokenClasses)
}
