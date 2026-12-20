import { Emitter } from '@shared/events/Emitter'
import { ScrollMap, type SourceBlock, type SourceScrollPosition } from '@shared/preview/ScrollMap'
import { isClosingMarker, readOpeningMarker } from '@shared/preview/sourceMarkers'
import { ScrollGlide } from '../base/ScrollGlide'

/** Keys that scroll the page: pressing one means the user scrolls the preview. */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

/**
 * Scrolls the preview along with the editor, and reports its own scrolling for
 * the editor to follow (see ScrollMap.ts for how a place in the text becomes a
 * place in the page, and back).
 *
 * - A scroll of the editor glides the preview to the same place (ScrollGlide).
 * - A change of the page (new text, an image loading, a resize) puts a
 *   following preview back in place at once, before anything is painted, so
 *   the text in view does not jump.
 * - Scrolling the preview yourself (wheel, keys, scroll bar, or a click, which
 *   may start a selection) makes it lead: it stops following, and reports where
 *   it is as it scrolls (onDidScroll), until the editor scrolls again. Only the
 *   leader reports, so the two windows never chase each other.
 *
 * Where the blocks are (the ScrollMap) is measured once per layout, when
 * needed: a scroll then costs a binary search, with no layout read.
 */
export class PreviewScroller {
  private readonly didScroll = new Emitter<SourceScrollPosition>()
  /** The user scrolled the preview: where it now is. At most once a frame. */
  readonly onDidScroll = this.didScroll.event

  /** The editor's last position, while the preview follows it. */
  private position: SourceScrollPosition | null = null
  /** The user scrolled the preview last: it leads, and reports its scrolling. */
  private leading = false
  private reportFrame: number | undefined
  private lineCount = 1
  private map: ScrollMap | undefined
  /** The layout the map was measured in, to tell real resizes from repeats. */
  private mapLayout = ''
  private readonly glide: ScrollGlide

  constructor(
    private readonly scroller: HTMLElement,
    private readonly content: HTMLElement
  ) {
    this.glide = new ScrollGlide(scroller)
    const resizes = new ResizeObserver(() => this.layoutChanged())
    resizes.observe(content)
    resizes.observe(scroller)

    const takeOver = (): void => {
      this.follow(null)
      this.leading = true
    }
    scroller.addEventListener('wheel', takeOver, { passive: true })
    scroller.addEventListener('pointerdown', takeOver)
    window.addEventListener('keydown', (event) => {
      if (SCROLL_KEYS.has(event.key)) takeOver()
    })
    scroller.addEventListener('scroll', () => this.scrolled())
  }

  /**
   * Follows the editor from now on, gliding to `position` (jumping there when
   * `glide` is false). Null: stops following, and stays where it is.
   */
  follow(position: SourceScrollPosition | null, glide = true): void {
    this.position = position
    if (!position) return this.glide.stop()
    this.leading = false
    this.scrollTo(glide)
  }

  /** The document line shown at `clientY` (from the top of the window). */
  lineAt(clientY: number): number {
    const y = clientY - this.scroller.getBoundingClientRect().top + this.scroller.scrollTop
    const line = Math.floor(this.scrollMap().lineAt(y))
    return Math.min(Math.max(line, 0), this.lineCount - 1)
  }

  /**
   * The page was rendered again, from a text of `lineCount` lines. `position`
   * is where the editor stands in that text, when known. A preview that
   * follows the editor goes back in place.
   */
  rendered(lineCount: number, position: SourceScrollPosition | null): void {
    this.lineCount = lineCount
    this.map = undefined
    if (!this.position) return
    if (position) this.position = position
    this.scrollTo(false)
  }

  /** Called before paint, after an image loaded, the window was resized... */
  private layoutChanged(): void {
    if (this.layout() === this.mapLayout) return
    this.map = undefined
    if (this.position) this.scrollTo(false)
  }

  /** Glides there, or jumps; a glide under way just heads to the new place. */
  private scrollTo(glide: boolean): void {
    if (glide) this.glide.glide(this.target)
    else if (!this.glide.gliding) this.glide.jump(this.target() ?? this.scroller.scrollTop)
  }

  /** Where the editor's position is in this page, while following it. */
  private readonly target = (): number | undefined =>
    this.position
      ? this.scrollMap().scrollTopFor(this.position, this.scroller.clientHeight)
      : undefined

  /** Reports the user's scrolling, once a frame, while the preview leads. */
  private scrolled(): void {
    if (!this.leading || this.reportFrame !== undefined) return
    this.reportFrame = requestAnimationFrame(() => {
      this.reportFrame = undefined
      if (!this.leading) return
      const { scrollTop, clientHeight } = this.scroller
      this.didScroll.fire(this.scrollMap().positionAt(scrollTop, clientHeight))
    })
  }

  private scrollMap(): ScrollMap {
    if (!this.map) {
      this.mapLayout = this.layout()
      const blocks = measureBlocks(this.content, this.scroller)
      this.map = ScrollMap.build(blocks, this.lineCount, this.scroller.scrollHeight)
    }
    return this.map
  }

  /** The sizes the map depends on. */
  private layout(): string {
    const { offsetWidth, offsetHeight } = this.content
    return `${offsetWidth}x${offsetHeight}/${this.scroller.clientHeight}`
  }
}

/**
 * The marked blocks of the page (sourceMarkers.ts), with where each one is,
 * from the top of the scrolled content. A block is everything between its two
 * markers, usually one element: its extent is the union of what lies there.
 * Markers that raw HTML split apart (an opening tag in one block, the closing
 * one in another) are not siblings: those blocks are left out.
 */
function measureBlocks(content: HTMLElement, scroller: HTMLElement): SourceBlock[] {
  const origin = scroller.getBoundingClientRect().top - scroller.scrollTop
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_COMMENT)
  const open: { readonly marker: Comment; readonly from: number; readonly to: number }[] = []
  const blocks: SourceBlock[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const comment = node as Comment
    const lines = readOpeningMarker(comment.data)
    if (lines) {
      open.push({ marker: comment, ...lines })
      continue
    }
    if (!isClosingMarker(comment.data)) continue
    const block = open.pop()
    const extent = block && extentBetween(block.marker, comment)
    if (!block || !extent) continue
    blocks.push({
      from: block.from,
      to: block.to,
      top: extent.top - origin,
      bottom: extent.bottom - origin
    })
  }
  return blocks
}

const textRange = document.createRange()

/**
 * The vertical extent, on screen, of the nodes between two sibling markers.
 * Elements give their box; text, the box of its lines (a Range over the text
 * node's own content: a Range placed between siblings would have to count them,
 * which makes measuring a long page slow). Nothing visible: undefined.
 */
function extentBetween(start: Comment, end: Comment): { top: number; bottom: number } | undefined {
  if (start.parentNode !== end.parentNode) return undefined
  let top = Infinity
  let bottom = -Infinity
  for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) {
    let rect: DOMRect
    if (node instanceof Element) rect = node.getBoundingClientRect()
    else if (node instanceof Text && node.data.trim()) {
      textRange.selectNodeContents(node)
      rect = textRange.getBoundingClientRect()
    } else continue
    if (rect.width === 0 && rect.height === 0) continue
    top = Math.min(top, rect.top)
    bottom = Math.max(bottom, rect.bottom)
  }
  return top <= bottom ? { top, bottom } : undefined
}
