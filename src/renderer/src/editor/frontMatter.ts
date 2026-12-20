import { yamlLanguage } from '@codemirror/lang-yaml'
import { ensureSyntaxTree, foldEffect, foldNodeProp, syntaxTree } from '@codemirror/language'
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state'
import { parseMixed, type SyntaxNode } from '@lezer/common'
import { tags } from '@lezer/highlight'
import type { BlockContext, Line, MarkdownConfig } from '@lezer/markdown'

/*
 * YAML front matter in the editor:
 *
 *   ---
 *   env: lecture
 *   ---
 *
 * Plain Markdown reads this block as a rule followed by a heading ("env: lecture"
 * underlined by "---"). This extension of the Markdown parser reads it as a
 * FrontMatter node instead, with its content highlighted as YAML and the whole
 * block foldable from its first line.
 *
 * The parser reads one line at a time and cannot look ahead for the closing fence
 * (a decision based on a distant line would go stale as the document is edited),
 * so the block is recognised from its first two lines: "---", then a `key:` line
 * or the closing fence. A document that merely starts with a rule is left alone.
 * An unclosed block runs to the end of the document, as it would in YAML.
 *
 * Reading and writing keys works on the text and lives in shared/markdown/frontMatter.ts.
 */

const FRONT_MATTER = 'FrontMatter'
const MARK = 'FrontMatterMark'
const CONTENT = 'FrontMatterContent'

const KEY_LINE = /^[\p{L}\p{N}_-][^:#]*:(\s|$)/u

function isFence(text: string): boolean {
  const trimmed = text.trimEnd()
  return trimmed === '---' || trimmed === '...'
}

function parseFrontMatter(cx: BlockContext, line: Line): boolean {
  if (cx.lineStart !== 0 || cx.parentType().name !== 'Document') return false
  if (line.text.trimEnd() !== '---') return false
  const second = cx.peekLine()
  if (!KEY_LINE.test(second) && !isFence(second)) return false

  const children = [cx.elt(MARK, 0, line.text.trimEnd().length)]
  let contentFrom = -1
  let end = line.text.length
  let closed = false
  while (cx.nextLine()) {
    if (isFence(line.text)) {
      if (contentFrom >= 0) children.push(cx.elt(CONTENT, contentFrom, cx.prevLineEnd()))
      children.push(cx.elt(MARK, cx.lineStart, cx.lineStart + line.text.trimEnd().length))
      end = cx.lineStart + line.text.length
      closed = true
      cx.nextLine()
      break
    }
    if (contentFrom < 0) contentFrom = cx.lineStart
    end = cx.lineStart + line.text.length
  }
  if (!closed && contentFrom >= 0) children.push(cx.elt(CONTENT, contentFrom, end))
  cx.addElement(cx.elt(FRONT_MATTER, 0, end, children))
  return true
}

/** Folded, the block reads "---…": from the end of the first line to the closing fence. */
function foldRange(node: SyntaxNode): { from: number; to: number } | null {
  const open = node.firstChild
  const close = node.lastChild
  if (!open || !close || close === open || close.name !== MARK) return null
  return { from: open.to, to: close.to }
}

/** Pass to markdown({ extensions }). */
export const frontMatterSyntax: MarkdownConfig = {
  defineNodes: [
    { name: FRONT_MATTER, block: true },
    { name: MARK, style: tags.meta },
    { name: CONTENT }
  ],
  parseBlock: [{ name: FRONT_MATTER, before: 'HorizontalRule', parse: parseFrontMatter }],
  props: [foldNodeProp.add({ [FRONT_MATTER]: foldRange })],
  wrap: parseMixed((node) => (node.name === CONTENT ? { parser: yamlLanguage.parser } : null))
}

/** How long to wait for the parser at startup; the block is parsed first anyway. */
const PARSE_TIMEOUT_MS = 50

/**
 * The transaction that folds a closed front matter block and puts the cursor at
 * the start of the body (a cursor left at the very top would type before the
 * "---"). Undefined when the document has no front matter.
 */
export function foldFrontMatter(state: EditorState): TransactionSpec | undefined {
  const tree = ensureSyntaxTree(state, state.doc.length, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
  const node = tree.topNode.firstChild
  if (node?.name !== FRONT_MATTER) return undefined
  const range = foldRange(node)
  if (!range) return undefined
  const body = Math.min(state.doc.lineAt(range.to).to + 1, state.doc.length)
  return {
    effects: foldEffect.of(range),
    selection: EditorSelection.cursor(body)
  }
}
