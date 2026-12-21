/** Written to editor.css on first launch. A short guide to the classes users can style. */
export const EDITOR_CSS_TEMPLATE = `/*
 * Asta editor stylesheet.
 * Anything here overrides the built-in look, and applies as soon as you save.
 *
 * Variables (set on :root):
 *   --background  --foreground  --muted  --border  --selection  --caret
 *   --chrome (the frame: title bar, status bar and the thin strips around the page)
 *   --popover (command bar list)  --active-line (current line highlight)
 *   --accent (workbench.accentColor picks one; any colour here wins), and from it
 *   --accent-soft and --selection
 *   --frame-inset (width of the side strips)  --frame-radius (the page's corners)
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

/** Written to preview.css on first launch. A short guide to styling the preview. */
export const PREVIEW_CSS_TEMPLATE = `/*
 * Asta preview stylesheet.
 * Anything here overrides the built-in look of the preview window, and applies
 * as soon as you save. Open the preview with Cmd+Shift+V (Ctrl+Shift+V).
 *
 * The document is ordinary HTML inside .preview-content: h1 ... h6, p, a, ul, ol,
 * li, blockquote, pre, code, table, th, td, hr, img... Style them as on any page.
 *
 * Variables (set on :root):
 *   --preview-font-family  --preview-heading-font-family  --preview-code-font-family
 *   --preview-font-size  --preview-line-height
 *   --preview-max-width (the text column)  --preview-padding (space around it)
 *   --preview-link  --preview-quote  --preview-rule (borders of tables, rules...)
 *   --preview-code-background
 *   --background  --foreground  --muted  --accent (shared with the editor)
 *
 * Code blocks are coloured as in the editor, with the same classes and variables
 * (set them here too: the editor's editor.css does not reach the preview):
 *   --syntax-comment  --syntax-tag  --syntax-attribute  --syntax-string
 *   --syntax-keyword  --syntax-number  --syntax-heading  --syntax-mark ...
 *   .tok-keyword  .tok-string  .tok-number  .tok-comment  .tok-function ...
 *
 * Examples:
 *
 * :root { --preview-font-family: Georgia, serif; --preview-max-width: 40em; }
 * .preview-content h1 { border-bottom: 1px solid var(--preview-rule); }
 * :root { --syntax-keyword: #b4005a; }
 * @media print { ... }
 *
 * Environments (each has its own preview.css too, applied after this one):
 *   [data-environment="lecture"] .preview-content h1 { ... }
 *
 * Components: style their classes here, or in a <style> block in the component
 * file. This file wins over both the built-in look and component styles.
 */
`
