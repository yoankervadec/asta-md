/**
 * Something wrong with a component call or a component file, for the editor's
 * diagnostics and the terminal. Offsets are in the document; problems found inside
 * a component's own output are pinned to the call that produced it.
 */
export interface ComponentProblem {
  readonly message: string
  readonly severity: 'error' | 'warning'
  readonly from: number
  readonly to: number
  /** The component the problem is about, when there is one. */
  readonly component?: string
  /** What kind of problem it is, when something can fix it (the editor's quick fixes). */
  readonly code?: 'unknownComponent'
}
