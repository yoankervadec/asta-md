import type { Extension } from '@codemirror/state'
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view'
import { Emitter } from '@shared/events/Emitter'
import { viewportFraction, type SourceScrollPosition } from '@shared/preview/ScrollMap'
import { ScrollGlide } from '../base/ScrollGlide'

/**
 * The editor's side of the scroll sync (see ScrollMap.ts): where it is
 * scrolled to, as a place in the text rather than in pixels, and scrolling it
 * to a place the preview reports.
 *
 * Reading: fires when the editor scrolls, whoever scrolls it (the user, a
 * cursor move, Find), and when it is resized, at most once a frame: the
 * position is read in CodeMirror's measure phase, after its own layout work.
 * Edits that move the text without scrolling do not fire; the preview gets the
 * position with the new text instead. "Scrolls" means the scroll offset
 * changed: Chromium also sends scroll events as the user types, with the
 * offset unchanged, and those must not count.
 *
 * Following: follow() glides the editor to the preview's place (ScrollGlide).
 * While it follows, it does not fire: its scrolling is the preview's, not news
 * for the preview. Touching the editor (wheel, click, a key) ends that, and its
 * scrolling is reported again.
 */
export class EditorScroller {
  private readonly didScroll = new Emitter<SourceScrollPosition>()
  /** The editor scrolled, not following the preview. */
  readonly onDidScroll = this.didScroll.event

  private view: EditorView | undefined
  private glide: ScrollGlide | undefined
  /** The preview's position, while the editor follows it. */
  private following: SourceScrollPosition | null = null
  /** The scroll offset and size at the last measure, to notice them changing. */
  private layout = ''

  /** To pass to the EditorController. */
  extension(): Extension {
    const takeOver = (): void => this.follow(null)
    return [
      ViewPlugin.define(
        (view) => {
          this.view = view
          this.glide = new ScrollGlide(view.scrollDOM)
          return {
            update: (update: ViewUpdate) => {
              if (update.geometryChanged) this.measure(update.view)
            },
            destroy: () => {
              if (this.view !== view) return
              this.glide?.stop()
              this.view = this.glide = undefined
            }
          }
        },
        { eventObservers: { scroll: (_event, view) => this.measure(view) } }
      ),
      EditorView.domEventObservers({
        wheel: takeOver,
        mousedown: takeOver,
        touchstart: takeOver,
        keydown: takeOver
      })
    ]
  }

  /** The position now, read from the layout; undefined while the editor is not shown. */
  read(): SourceScrollPosition | undefined {
    return this.view && readPosition(this.view)
  }

  /**
   * Follows the preview: glides to `position`, and stops reporting its own
   * scrolling until the user touches the editor. Null: stops following.
   */
  follow(position: SourceScrollPosition | null): void {
    this.following = position
    if (position) this.glide?.glide(this.target)
    else this.glide?.stop()
  }

  private readonly target = (): number | undefined =>
    this.view && this.following ? scrollTopFor(this.view, this.following) : undefined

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
        if (!this.following) this.didScroll.fire(position)
      }
    })
  }
}

/** Where the text is in the editor's scrolled content: from its first line's top to its last line's bottom. */
function textExtent(view: EditorView): { top: number; bottom: number } {
  const scroller = view.scrollDOM
  const top = view.documentTop - scroller.getBoundingClientRect().top + scroller.scrollTop
  return { top, bottom: top + view.lineBlockAt(view.state.doc.length).bottom }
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
  const { scrollTop, scrollHeight, clientHeight } = view.scrollDOM
  const viewport = viewportFraction(scrollTop, scrollHeight, clientHeight)
  // Heights from the top of the scrolled content.
  const anchor = scrollTop + viewport * clientHeight
  const text = textExtent(view)
  const doc = view.state.doc

  if (anchor < text.top) return { line: 0, viewport }
  if (anchor >= text.bottom) {
    const below = scrollHeight - text.bottom
    const past = below > 0 ? Math.min((anchor - text.bottom) / below, 1) : 1
    return { line: doc.lines + past, viewport }
  }
  const block = view.lineBlockAtHeight(anchor - text.top)
  const first = doc.lineAt(block.from).number - 1
  const end = doc.lineAt(block.to).number
  const within = block.height > 0 ? (anchor - text.top - block.top) / block.height : 0
  return { line: first + (end - first) * Math.min(Math.max(within, 0), 1), viewport }
}

/**
 * The scroll offset that shows a position's line where it is in the other
 * window's viewport: the inverse of readPosition. Lines past the end of the
 * text (the preview may have an older one) go to the end.
 */
function scrollTopFor(view: EditorView, position: SourceScrollPosition): number {
  const { scrollHeight, clientHeight } = view.scrollDOM
  const text = textExtent(view)
  const doc = view.state.doc
  let height: number
  if (position.line <= 0) height = 0
  else if (position.line >= doc.lines) {
    const past = Math.min(position.line - doc.lines, 1)
    height = text.bottom + past * (scrollHeight - text.bottom)
  } else {
    const block = view.lineBlockAt(doc.line(Math.floor(position.line) + 1).from)
    const first = doc.lineAt(block.from).number - 1
    const end = doc.lineAt(block.to).number
    height = text.top + block.top + (block.height * (position.line - first)) / (end - first)
  }
  const max = Math.max(scrollHeight - clientHeight, 0)
  return Math.min(Math.max(height - position.viewport * clientHeight, 0), max)
}
