import { syntaxTree } from '@codemirror/language'
import { EditorState, RangeSetBuilder, type Extension, type Transaction } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate
} from '@codemirror/view'

/*
 * Two ways of writing with fewer distractions, each a setting and a command:
 * - Typewriter mode: the cursor's line stays in the middle of the window as
 *   you type, and the text scrolls instead. Space above the first line and
 *   below the last lets them reach the middle too.
 * - Focus mode: everything but the paragraph (or heading, code block, table...)
 *   the cursor is in fades, while the editor has focus.
 */

/** Edits and keyboard moves keep the cursor centred; a click does not move the text. */
function recentres(transaction: Transaction): boolean {
  if (transaction.isUserEvent('select.pointer')) return false
  return ['input', 'delete', 'move', 'select', 'undo', 'redo'].some((event) =>
    transaction.isUserEvent(event)
  )
}

export function typewriterMode(): Extension {
  return [
    EditorState.transactionExtender.of((transaction) => {
      if (!recentres(transaction)) return null
      const head = transaction.newSelection.main.head
      return { effects: EditorView.scrollIntoView(head, { y: 'center' }) }
    }),
    EditorView.editorAttributes.of({ class: 'cm-typewriter' }),
    EditorView.theme({
      '&.cm-typewriter .cm-content': { paddingTop: '45vh', paddingBottom: '45vh' }
    })
  ]
}

/** Blocks focus mode keeps bright, as a whole. */
const BLOCK =
  /^(Paragraph|(ATX|Setext)Heading\d|FencedCode|CodeBlock|Table|HTMLBlock|CommentBlock|FrontMatter|LinkReference|HorizontalRule)$/

/** The lines (from, to positions) of the block the main cursor is in; its own line on a blank one. */
export function currentBlock(state: EditorState): { from: number; to: number } {
  const head = state.selection.main.head
  for (const side of [-1, 1] as const) {
    for (let node = syntaxTree(state).resolveInner(head, side); node; node = node.parent!) {
      if (BLOCK.test(node.name)) {
        return { from: state.doc.lineAt(node.from).from, to: state.doc.lineAt(node.to).to }
      }
      if (!node.parent) break
    }
  }
  const line = state.doc.lineAt(head)
  return { from: line.from, to: line.to }
}

const dimmed = Decoration.line({ class: 'cm-dimmed' })

class FocusPlugin {
  decorations: DecorationSet

  constructor(view: EditorView) {
    this.decorations = this.build(view)
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.selectionSet || update.viewportChanged) {
      this.decorations = this.build(update.view)
    }
  }

  /** Every visible line outside the current block, dimmed. */
  private build(view: EditorView): DecorationSet {
    const { from, to } = currentBlock(view.state)
    const builder = new RangeSetBuilder<Decoration>()
    for (const range of view.visibleRanges) {
      for (let pos = range.from; pos <= range.to;) {
        const line = view.state.doc.lineAt(pos)
        if (line.to < from || line.from > to) builder.add(line.from, line.from, dimmed)
        pos = line.to + 1
      }
    }
    return builder.finish()
  }
}

export function focusMode(): Extension {
  return [
    ViewPlugin.fromClass(FocusPlugin, { decorations: (plugin) => plugin.decorations }),
    EditorView.theme({
      '.cm-line': { transition: 'opacity 150ms ease-out' },
      '&.cm-focused .cm-line.cm-dimmed': { opacity: 'var(--focus-mode-dim, 0.3)' }
    })
  ]
}
