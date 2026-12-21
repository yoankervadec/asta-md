import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState, SelectionRange } from '@codemirror/state'
import type { SyntaxNode, Tree } from '@lezer/common'

/** What a copy holds, as Markdown to render to rich text. */
export interface CopiedMarkdown {
  /** The text copied, as the editor puts it on the clipboard (plain text). */
  readonly text: string
  /**
   * The Markdown to render: the copied text, widened to whole blocks where
   * cutting one would change what it is (a code block, a table, raw HTML).
   */
  readonly markdown: string
  /**
   * A run of text within one line, short of the whole line: render it as inline
   * HTML, with no paragraph around it, so it pastes into a sentence.
   */
  readonly inline: boolean
}

/**
 * Blocks whose part means something else than the whole: lines from inside a
 * code block render as prose, half a table as text, half an HTML block as
 * broken HTML. A copy that cuts one renders the whole of it; a copy that stays
 * inside one is plain text only.
 */
const WHOLE_BLOCKS = new Set([
  'FencedCode',
  'CodeBlock',
  'HTMLBlock',
  'CommentBlock',
  'ProcessingInstructionBlock',
  'Table',
  'FrontMatter'
])

/** Parsing further than this to read a copy is not worth the wait: plain text. */
const PARSE_TIMEOUT_MS = 200

/**
 * What a copy (or a cut) of the editor's selection holds as Markdown, read
 * before the copy happens; null when it should stay plain text only: nothing
 * to copy, a part of a code block or of the front matter, a tree not parsed in
 * time.
 *
 * The copied text follows the editor's own: the selected ranges, joined by
 * line breaks, or the cursors' whole lines when nothing is selected.
 */
export function copiedMarkdown(state: EditorState): CopiedMarkdown | null {
  const ranges = copiedRanges(state)
  if (ranges.length === 0) return null
  const end = Math.max(...ranges.map((range) => range.to))
  const tree = ensureSyntaxTree(state, end, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
  if (tree.length < end) return null
  const parts = ranges.map((range) => copiedPart(state, tree, range))
  if (parts.some((part) => part === null)) return null
  const text = ranges.map((range) => state.sliceDoc(range.from, range.to)).join(state.lineBreak)
  if (parts.length === 1) return { text, ...parts[0]! }
  return { text, markdown: parts.map((part) => part!.markdown).join('\n\n'), inline: false }
}

type Range = { readonly from: number; readonly to: number }

/** As CodeMirror copies: the selected ranges, or else each cursor's line (once). */
function copiedRanges(state: EditorState): Range[] {
  const selected = state.selection.ranges.filter((range) => !range.empty)
  if (selected.length > 0) return selected.map(({ from, to }: SelectionRange) => ({ from, to }))
  const lines: Range[] = []
  let upto = -1
  for (const { from } of state.selection.ranges) {
    const line = state.doc.lineAt(from)
    if (line.number > upto) lines.push({ from: line.from, to: line.to })
    upto = line.number
  }
  return lines
}

function copiedPart(
  state: EditorState,
  tree: Tree,
  range: Range
): Omit<CopiedMarkdown, 'text'> | null {
  const first = wholeBlockAt(tree, range.from, 1)
  const last = wholeBlockAt(tree, range.to, -1)
  if (first && last && first.from === last.from) {
    // Inside one such block: only all of it renders (front matter, never).
    const all = range.from <= first.from && range.to >= first.to
    if (!all || first.name === 'FrontMatter') return null
  }
  // The front matter is no part of what a reader sees: a copy starting in it
  // starts after it.
  let from = first ? (first.name === 'FrontMatter' ? first.to : first.from) : range.from
  const to = last && last.name !== 'FrontMatter' ? last.to : range.to
  from = Math.min(from, to)
  const markdown = state.sliceDoc(from, to)
  if (markdown.trim() === '') return null
  return { markdown, inline: from === range.from && to === range.to && isInline(state, range) }
}

/**
 * The outermost block around `pos` that cannot be cut (WHOLE_BLOCKS), if any.
 * `side` 1 for a copy's start (a block starting there is in it), -1 for its end
 * (a block ending there is).
 */
function wholeBlockAt(tree: Tree, pos: number, side: -1 | 1): SyntaxNode | null {
  let found: SyntaxNode | null = null
  for (let node: SyntaxNode | null = tree.resolveInner(pos, side); node; node = node.parent) {
    if (WHOLE_BLOCKS.has(node.name)) found = node
  }
  return found
}

/** Within one line, and short of all its text (leading markers and spaces aside). */
function isInline(state: EditorState, range: Range): boolean {
  const line = state.doc.lineAt(range.from)
  if (range.to > line.to) return false
  const text = line.text
  const contentStart = line.from + text.length - text.trimStart().length
  const contentEnd = line.from + text.trimEnd().length
  return range.from > contentStart || range.to < contentEnd
}
