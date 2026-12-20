import { ensureSyntaxTree, foldedRanges, syntaxTree, unfoldEffect } from '@codemirror/language'
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

/*
 * The document's outline: its headings, read from the editor's syntax tree, so
 * a "#" in a code block or front matter is not a heading.
 */

export interface OutlineHeading {
  /** 1 to 6. */
  readonly level: number
  /** The heading's text without its marks ("#", "===") or inline markup. */
  readonly text: string
  /** Where the heading starts (its first line, after any quote or list marks). */
  readonly from: number
  /** Where it ends. */
  readonly to: number
}

/** How long the parser may work to reach the end of the document. */
const PARSE_TIMEOUT_MS = 200

const HEADING_NODE = /^(ATX|Setext)Heading([1-6])$/

/** Every heading, in document order. Empty headings ("#" alone) are left out. */
export function documentHeadings(state: EditorState): OutlineHeading[] {
  const tree = ensureSyntaxTree(state, state.doc.length, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
  const headings: OutlineHeading[] = []
  tree.iterate({
    enter: (node) => {
      const match = HEADING_NODE.exec(node.name)
      if (!match) return
      const firstLine = state.doc.lineAt(node.from)
      const source = state.sliceDoc(node.from, Math.min(node.to, firstLine.to))
      const text = match[1] === 'ATX' ? atxText(source) : plainText(source)
      if (text) headings.push({ level: Number(match[2]), text, from: node.from, to: node.to })
      return false
    }
  })
  return headings
}

/** The heading whose section holds `pos`: the last one starting at or before it. */
export function headingAt(headings: readonly OutlineHeading[], pos: number): number {
  let found = -1
  for (let i = 0; i < headings.length && headings[i].from <= pos; i++) found = i
  return found
}

/**
 * Moves the cursor to `pos`, opens any fold that hides it, and scrolls it near
 * the top of the window.
 */
export function revealPosition(state: EditorState, pos: number): TransactionSpec {
  const unfold: ReturnType<typeof unfoldEffect.of>[] = []
  foldedRanges(state).between(0, state.doc.length, (from, to) => {
    // A fold hides (from, to]: the line it starts on stays visible.
    if (from < pos && pos <= to) unfold.push(unfoldEffect.of({ from, to }))
  })
  return {
    selection: EditorSelection.cursor(pos),
    effects: [...unfold, EditorView.scrollIntoView(pos, { y: 'start', yMargin: 48 })],
    userEvent: 'select'
  }
}

/** "## Title ##" -> "Title". */
function atxText(source: string): string {
  const withoutMarks = source.replace(/^#{1,6}/, '').replace(/(^|\s)#+\s*$/, '')
  return plainText(withoutMarks)
}

/**
 * The text a reader sees: links and images reduced to their text, emphasis and
 * code marks dropped, HTML tags removed. Good enough for a list of headings;
 * not a Markdown renderer.
 */
export function plainText(source: string): string {
  return source
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!?\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/(\*\*|__|~~|\*|_|`)(?=\S)([^]*?\S)\1/g, '$2')
    .replace(/\\([\\`*_{}[\]()#+\-.!~|<>])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}
