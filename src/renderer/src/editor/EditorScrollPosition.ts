import type { Extension } from '@codemirror/state'
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view'
import { Emitter } from '@shared/events/Emitter'
import { viewportFraction, type SourceScrollPosition } from '@shared/preview/ScrollMap'

/**
 * Where the editor is scrolled to, as a place in the text rather than in
 * pixels (see ScrollMap.ts): what the preview follows.
 *
 * Fires when the editor scrolls, whoever scrolls it (the user, a cursor move,
 * Find), and when it is resized, at most once a frame: the position is read in
 * CodeMirror's measure phase, after its own layout work. Edits that move the
 * text without scrolling do not fire; the preview gets the position with the
 * new text instead.
 *
 * "Scrolls" means the scroll offset changed: Chromium also sends scroll events
 * as the user types, with the offset unchanged, and those must not count (the
 * preview would take them for a request to follow).
 */
export class EditorScrollPosition {
  private readonly didScroll = new Emitter<SourceScrollPosition>()
  readonly onDidScroll = this.didScroll.event

  private view: EditorView | undefined
  /** The scroll offset and size at the last measure, to notice them changing. */
  private layout = ''

  /** To pass to the EditorController. */
  extension(): Extension {
    return ViewPlugin.define(
      (view) => {
        this.view = view
        return {
          update: (update: ViewUpdate) => {
            if (update.geometryChanged) this.measure(update.view)
          },
          destroy: () => {
            if (this.view === view) this.view = undefined
          }
        }
      },
      { eventObservers: { scroll: (_event, view) => this.measure(view) } }
    )
  }

  /** The position now, read from the layout; undefined while the editor is not shown. */
  read(): SourceScrollPosition | undefined {
    return this.view && readPosition(this.view)
  }

  private measure(view: EditorView): void {
    view.requestMeasure({
      key: this,
      read: (view) => {
        const { scrollTop, clientWidth, clientHeight } = view.scrollDOM
        return {
          position: readPosition(view),
          layout: `${scrollTop} ${clientWidth}x${clientHeight}`
        }
      },
      write: ({ position, layout }) => {
        if (layout === this.layout) return
        this.layout = layout
        this.didScroll.fire(position)
      }
    })
  }
}

/**
 * The line at the anchor (whose place in the viewport slides with the scroll,
 * see viewportFraction), with how far down that line the anchor is: a long
 * paragraph is one line wrapped over many rows. A folded range counts as the
 * lines it hides. The padding above the first line counts as line 0; the
 * space below the last (scrollBeyondLastLine) goes from the line count to the
 * line count + 1.
 */
function readPosition(view: EditorView): SourceScrollPosition {
  const scroller = view.scrollDOM
  const { scrollTop, scrollHeight, clientHeight } = scroller
  const viewport = viewportFraction(scrollTop, scrollHeight, clientHeight)
  // Heights from the top of the scrolled content.
  const anchor = scrollTop + viewport * clientHeight
  const documentTop = view.documentTop - scroller.getBoundingClientRect().top + scrollTop
  const doc = view.state.doc
  const documentBottom = documentTop + view.lineBlockAt(doc.length).bottom

  if (anchor < documentTop) return { line: 0, viewport }
  if (anchor >= documentBottom) {
    const below = scrollHeight - documentBottom
    const past = below > 0 ? Math.min((anchor - documentBottom) / below, 1) : 1
    return { line: doc.lines + past, viewport }
  }
  const block = view.lineBlockAtHeight(anchor - documentTop)
  const first = doc.lineAt(block.from).number - 1
  const end = doc.lineAt(block.to).number
  const within = block.height > 0 ? (anchor - documentTop - block.top) / block.height : 0
  return { line: first + (end - first) * Math.min(Math.max(within, 0), 1), viewport }
}
