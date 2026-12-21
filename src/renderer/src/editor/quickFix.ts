import { forEachDiagnostic, type Action } from '@codemirror/lint'
import type { EditorState } from '@codemirror/state'

/** A fix offered by a diagnostic, with the range that diagnostic covers. */
export interface QuickFix {
  readonly action: Action
  readonly from: number
  readonly to: number
}

/**
 * The fixes of every diagnostic touching `pos` (its ends included, so a cursor
 * just after an underlined word still counts), in document order.
 */
export function quickFixesAt(state: EditorState, pos: number): QuickFix[] {
  const fixes: QuickFix[] = []
  forEachDiagnostic(state, (diagnostic, from, to) => {
    if (pos < from || pos > to) return
    for (const action of diagnostic.actions ?? []) fixes.push({ action, from, to })
  })
  return fixes
}
