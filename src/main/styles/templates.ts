/** Written to editor.css on first launch. A short guide to the classes users can style. */
export const EDITOR_CSS_TEMPLATE = `/*
 * Asta editor stylesheet.
 * Anything here overrides the built-in look, and applies as soon as you save.
 *
 * Variables (set on :root):
 *   --background  --foreground  --muted  --border  --selection  --caret
 *   --chrome (title and status bars)  --popover (command bar list)
 *   --accent  --accent-soft  --active-line (current line highlight)
 *   --syntax-heading  --syntax-mark  --syntax-link  --syntax-code  --syntax-quote
 *   --syntax-comment  --syntax-tag  --syntax-attribute  --syntax-string
 *   --syntax-keyword  --syntax-number
 *
 * Markdown tokens:
 *   .tok-heading (all levels)  .tok-heading1 ... .tok-heading6
 *   .tok-emphasis  .tok-strong  .tok-strikethrough
 *   .tok-link  .tok-url  .tok-label  .tok-code (inline and fenced code)
 *   .tok-quote  .tok-list  .tok-hr  .tok-escape  .tok-entity
 *   .tok-mark (the # * _ \` > - markers themselves)
 *
 * HTML and code tokens:
 *   .tok-tag  .tok-attribute  .tok-attribute-value  .tok-bracket  .tok-comment
 *   .tok-keyword  .tok-string  .tok-number  .tok-atom  .tok-variable  .tok-function
 *   .tok-property  .tok-type  .tok-operator  .tok-punctuation  .tok-meta
 *
 * Editor parts:
 *   .cm-content (the text area)  .cm-line  .cm-currentLine  .cm-gutters  .cm-foldPlaceholder
 *   .cm-searchMatch  .cm-selectionMatch  .cm-panels (find bar)
 *
 * Examples:
 *
 * :root { --syntax-heading: #b4005a; }
 * .tok-heading1 { font-size: 1.4em; }
 * .tok-mark { opacity: 0.4; }
 * :root { --active-line: transparent; }
 *
 * Environments (each has its own editor.css too, applied after this one):
 *   [data-environment="lecture"] .tok-heading1 { ... }
 *
 * Window parts:
 *   .title-bar  .status-bar  .command-bar  .command-bar__list  .command-bar__item
 */
`
