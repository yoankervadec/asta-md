import type { EditorState, Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { Store } from '../base/Store'
import { documentHeadings, sectionTrail, type OutlineHeading } from './outline'

export interface SectionTrailState {
  /** The texts of the headings above the cursor, outermost first; empty before any. */
  readonly trail: readonly string[]
}

/** How long typing must pause before the headings are read again. */
const HEADINGS_DELAY = 300

/**
 * The section the cursor is in, for the status bar: "Intro > Setup".
 *
 * Reading the headings walks the whole syntax tree, so it is done once, and
 * again after a pause in typing. In between, the headings found are mapped
 * through each edit, and moving the cursor only looks them up.
 */
export class SectionTrail extends Store<SectionTrailState> {
  private headings: OutlineHeading[] = []
  private timer: ReturnType<typeof setTimeout> | undefined

  /** Shows nothing until `reset` gives it the editor's first state. */
  constructor() {
    super({ trail: [] })
  }

  /** To pass to the EditorController. */
  extension(): Extension {
    return EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const { changes } = update
        this.headings = this.headings.map((heading) => ({
          ...heading,
          from: changes.mapPos(heading.from, -1),
          to: changes.mapPos(heading.to, 1)
        }))
        this.schedule(update.view)
      }
      if (update.docChanged || update.selectionSet) this.show(update.state)
    })
  }

  /** The editor's first state, or another document's: the headings are read again. */
  reset(state: EditorState): void {
    clearTimeout(this.timer)
    this.headings = documentHeadings(state)
    this.show(state)
  }

  private schedule(view: EditorView): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.reset(view.state), HEADINGS_DELAY)
  }

  private show(state: EditorState): void {
    const trail = sectionTrail(this.headings, state.selection.main.head).map((h) => h.text)
    const current = this.current.trail
    if (trail.length === current.length && trail.every((text, i) => text === current[i])) return
    this.update({ trail })
  }
}
