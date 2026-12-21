/*
 * The look of rich text on the clipboard, as inline styles: Mail, Pages, Word
 * and the like drop stylesheets and classes on paste, and keep a `style`
 * attribute. Only what makes the structure readable is given (code, quotes,
 * tables); fonts and sizes are left to the app pasted into.
 */

const MONOSPACE = 'font-family: Menlo, Consolas, monospace; font-size: 0.9em'
const BORDER = '#d0d7de'
const CODE_BACKGROUND = '#f6f8fa'

/** Inline styles by element, for the elements that need one. */
export const ELEMENT_STYLES: Readonly<Record<string, string>> = {
  pre: `background: ${CODE_BACKGROUND}; padding: 8px 12px; border-radius: 4px; white-space: pre-wrap; ${MONOSPACE}`,
  code: `background: ${CODE_BACKGROUND}; padding: 1px 4px; border-radius: 3px; ${MONOSPACE}`,
  blockquote: `margin: 0 0 1em; padding: 0 0 0 12px; border-left: 3px solid ${BORDER}; color: #57606a`,
  table: 'border-collapse: collapse',
  th: `border: 1px solid ${BORDER}; padding: 4px 8px`,
  td: `border: 1px solid ${BORDER}; padding: 4px 8px`,
  img: 'max-width: 100%',
  hr: `border: none; border-top: 1px solid ${BORDER}`
}

/** Code inside a <pre>: the block has the background already. */
export const CODE_IN_PRE_STYLE = 'font-family: inherit; font-size: inherit'

/** A task item: its box is a character, so no bullet before it. */
export const TASK_ITEM_STYLE = 'list-style: none'

/**
 * The syntax colours of code blocks (tok-* classes, tokenClasses.ts), light
 * only: pasted text sits on a white page. The same values as the light
 * scheme of styles/syntax-tokens.css: keep them in step.
 */
const TOKEN_STYLES: Readonly<Record<string, string>> = {
  'tok-heading': 'color: #1d4ed8; font-weight: 700',
  'tok-emphasis': 'font-style: italic',
  'tok-strong': 'font-weight: 700',
  'tok-strikethrough': 'text-decoration: line-through',
  'tok-link': 'color: #7c3aed',
  'tok-label': 'color: #7c3aed',
  'tok-url': 'color: #a1a1aa; text-decoration: underline',
  'tok-code': 'color: #b45309',
  'tok-quote': 'color: #6b7280; font-style: italic',
  'tok-mark': 'color: #a1a1aa',
  'tok-hr': 'color: #a1a1aa',
  'tok-escape': 'color: #a1a1aa',
  'tok-tag': 'color: #be123c',
  'tok-attribute': 'color: #b45309',
  'tok-attribute-value': 'color: #15803d',
  'tok-string': 'color: #15803d',
  'tok-bracket': 'color: #a1a1aa',
  'tok-punctuation': 'color: #a1a1aa',
  'tok-operator': 'color: #a1a1aa',
  'tok-comment': 'color: #6b7280; font-style: italic',
  'tok-keyword': 'color: #7c3aed',
  'tok-meta': 'color: #7c3aed',
  'tok-number': 'color: #0e7490',
  'tok-atom': 'color: #0e7490',
  'tok-function': 'color: #1d4ed8',
  'tok-type': 'color: #1d4ed8'
}

/** The inline style of a highlighted token, from its classes; '' for none. */
export function tokenStyle(classes: readonly string[]): string {
  return classes
    .map((name) => TOKEN_STYLES[name])
    .filter((style) => style !== undefined)
    .join('; ')
}

/** `style` with `extra` before it: what the element says itself wins. */
export function mergeStyle(extra: string, style: string | null): string {
  return style ? `${extra}; ${style}` : extra
}
