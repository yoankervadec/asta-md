import { GFM, parser } from '@lezer/markdown'

/**
 * The Markdown parser used outside the editor (formatter, and later the preview's
 * outline). CommonMark plus GitHub's extensions: tables, task lists, strikethrough,
 * autolinks. The editor uses the same parser through @codemirror/lang-markdown, so
 * both agree on what is a table, a list or a code block.
 */
export const markdownParser = parser.configure(GFM)
