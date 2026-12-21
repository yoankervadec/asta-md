import type { Text, TransactionSpec } from '@codemirror/state'
import type { TaskToggle } from '@shared/ipc/contract'
import { setTaskBox } from '@shared/markdown/taskItem'

/**
 * The edit that ticks or clears the box of the task item on a line (a checkbox
 * clicked in the preview): one character, one undo step. The selection is left
 * out, so the cursor stays where it was. Undefined when that line is no task
 * item, or its box already says so (the preview showed an older text).
 */
export function setTaskEdit(doc: Text, { line, done }: TaskToggle): TransactionSpec | undefined {
  if (line < 0 || line >= doc.lines) return undefined
  const { from, text } = doc.line(line + 1)
  const change = setTaskBox(text, done)
  if (!change) return undefined
  const at = from + change.column
  return {
    changes: { from: at, to: at + 1, insert: change.insert },
    userEvent: 'input.toggleTask'
  }
}
