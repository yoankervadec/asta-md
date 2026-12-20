import type { EditorState, Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { Store } from '../base/Store'
import { countProse, type ProseCount } from './wordCount'

export interface EditorStatusState {
  /** 1-based line and column of the main cursor. */
  readonly line: number
  readonly column: number
  readonly cursors: number
  /** Characters selected, across all selections. */
  readonly selectedChars: number
  /** Words of prose in the document (wordCount.ts), and its characters. */
  readonly words: number
  readonly characters: number
  /** The same for the selected text; null with nothing selected. */
  readonly selection: ProseCount | null
  /** Text is scrolled under the title bar. */
  readonly scrolledFromTop: boolean
  /** Text continues under the status bar. */
  readonly moreBelow: boolean
}

/** How long typing must pause before the word count is refreshed. */
const WORD_COUNT_DELAY = 300
/** How long a selection must stay before its words are counted (dragging changes it often). */
const SELECTION_COUNT_DELAY = 100

/**
 * What the status bar and title bar show about the editor: cursor position,
 * selection, word count, and scroll position (for the bars' edge lines).
 */
export class EditorStatus extends Store<EditorStatusState> {
  private wordTimer: ReturnType<typeof setTimeout> | undefined
  private selectionTimer: ReturnType<typeof setTimeout> | undefined

  /** Counts nothing until `reset` gives it the editor's first state. */
  constructor() {
    super({
      line: 1,
      column: 1,
      cursors: 1,
      selectedChars: 0,
      words: 0,
      characters: 0,
      selection: null,
      scrolledFromTop: false,
      moreBelow: false
    })
  }

  /** To pass to the EditorController. */
  extension(): Extension {
    return [
      EditorView.updateListener.of((update) => {
        if (update.selectionSet || update.docChanged) {
          this.update(EditorStatus.cursorState(update.state))
          this.scheduleSelectionCount(update.state)
        }
        if (update.docChanged) this.scheduleWordCount(update.state)
        if (update.geometryChanged) this.readScroll(update.view)
      }),
      EditorView.domEventHandlers({
        scroll: (_event, view) => {
          this.readScroll(view)
          return false
        }
      })
    ]
  }

  /** The editor's first state, or another document's: everything is read again from it. */
  reset(state: EditorState): void {
    clearTimeout(this.wordTimer)
    clearTimeout(this.selectionTimer)
    const { words, characters } = countProse(state)
    this.update({
      ...EditorStatus.cursorState(state),
      words,
      characters,
      selection: null,
      scrolledFromTop: false
    })
  }

  private static cursorState(
    state: EditorState
  ): Pick<EditorStatusState, 'line' | 'column' | 'cursors' | 'selectedChars'> {
    const { main, ranges } = state.selection
    const line = state.doc.lineAt(main.head)
    return {
      line: line.number,
      column: main.head - line.from + 1,
      cursors: ranges.length,
      selectedChars: ranges.reduce((sum, r) => sum + (r.to - r.from), 0)
    }
  }

  private scheduleWordCount(state: EditorState): void {
    clearTimeout(this.wordTimer)
    this.wordTimer = setTimeout(() => this.update(countProse(state)), WORD_COUNT_DELAY)
  }

  /** The selection's words, once it settles; none at once when nothing is selected. */
  private scheduleSelectionCount(state: EditorState): void {
    clearTimeout(this.selectionTimer)
    const ranges = state.selection.ranges.filter((range) => !range.empty)
    if (ranges.length === 0) {
      if (this.current.selection) this.update({ selection: null })
      return
    }
    this.selectionTimer = setTimeout(() => {
      let words = 0
      let characters = 0
      for (const range of ranges) {
        const count = countProse(state, range.from, range.to)
        words += count.words
        characters += count.characters
      }
      this.update({ selection: { words, characters } })
    }, SELECTION_COUNT_DELAY)
  }

  private readScroll(view: EditorView): void {
    const { scrollTop, scrollHeight, clientHeight } = view.scrollDOM
    this.update({
      scrolledFromTop: scrollTop > 0,
      moreBelow: scrollTop + clientHeight < scrollHeight - 1
    })
  }
}
