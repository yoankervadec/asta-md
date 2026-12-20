import { MarkdownFormatter } from '@shared/markdown/format/MarkdownFormatter'
import { diffText } from '@shared/text/TextDiff'
import type { EditorController } from '../editor/EditorController'

/**
 * Formats the editor's document.
 *
 * The formatter turns text into text; only the differences are applied, as one
 * transaction. So one undo reverts the whole format, and the cursor, folds and
 * scroll position stay where they were.
 */
export class DocumentFormatter {
  constructor(
    private readonly editor: EditorController,
    private readonly formatter = new MarkdownFormatter()
  ) {}

  /** Returns whether anything changed. */
  format(): boolean {
    const text = this.editor.document.toString()
    const edits = diffText(text, this.formatter.format(text))
    if (edits.length === 0) return false
    this.editor.apply({ changes: edits, userEvent: 'format' })
    return true
  }
}
